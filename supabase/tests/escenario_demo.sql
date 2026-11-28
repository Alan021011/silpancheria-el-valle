-- Prueba del escenario oficial de demostración.
-- Pegar en Supabase > SQL Editor (después de 01_nucleo.sql) y ejecutar.
-- Si todo cumple, devuelve una fila "ESCENARIO OK". Si algo falla, muestra el error.
-- Todo corre dentro de una transacción con ROLLBACK: no cambia tus datos.

begin;

create function pg_temp.verificar(p_caso text, p_obtenido anyelement, p_esperado anyelement)
returns void language plpgsql as $$
begin
  if p_obtenido is distinct from p_esperado then
    raise exception 'FALLA %: esperado %, obtenido %', p_caso, p_esperado, p_obtenido;
  end if;
end $$;

do $$
declare
  m1 bigint := (select id from mesas where nombre = 'Mesa 1');
  m3 bigint := (select id from mesas where nombre = 'Mesa 3');
  r101 jsonb; r102 jsonb; r103 jsonb;
  v record;
  c comandas;
  v_rechazado boolean;
begin
  perform reiniciar_demo();

  perform pg_temp.verificar('13 insumos', (select count(*)::int from insumos), 13);
  perform pg_temp.verificar('sin alertas al inicio', (select count(*)::int from alertas_stock), 0);

  -- Costos base oficiales
  for v in select m.* from margenes m loop
    perform pg_temp.verificar('costo base ' || v.producto_id, v.costo_actual, v.costo_base);
  end loop;

  -- 1) Alza de la carne
  perform actualizar_precio_insumo('INS-01', 0.0560);

  for v in
    select * from (values
      ('PROD-01', 11.40, 12.52, 59.3, 55.3),
      ('PROD-02', 15.40, 17.00, 56.0, 51.4),
      ('PROD-03',  9.55, 10.43, 56.6, 52.6)
    ) as e (id, ca, cn, ma, mn)
  loop
    perform pg_temp.verificar(v.id || ' costo anterior', (select costo_anterior from margenes where producto_id = v.id), v.ca);
    perform pg_temp.verificar(v.id || ' costo actual',   (select costo_actual   from margenes where producto_id = v.id), v.cn);
    perform pg_temp.verificar(v.id || ' margen anterior',(select margen_anterior from margenes where producto_id = v.id), v.ma);
    perform pg_temp.verificar(v.id || ' margen actual',  (select margen_actual  from margenes where producto_id = v.id), v.mn);
  end loop;
  perform pg_temp.verificar('alza guardada en historial',
    (select count(*)::int from precios_historicos where insumo_id = 'INS-01' and precio_unitario = 0.056), 1);

  -- 2) Tres pedidos en hora pico
  r101 := crear_pedido(m3, 'Mesa',
    '[{"producto_id":"PROD-01","cantidad":6},{"producto_id":"PROD-04","cantidad":4}]');
  r102 := crear_pedido(null, 'Para llevar',
    '[{"producto_id":"PROD-01","cantidad":4},{"producto_id":"PROD-03","cantidad":4},{"producto_id":"PROD-05","cantidad":2}]');
  r103 := crear_pedido(m1, 'Mesa',
    '[{"producto_id":"PROD-03","cantidad":2},{"producto_id":"PROD-04","cantidad":2},{"producto_id":"PROD-05","cantidad":2}]');

  perform pg_temp.verificar('numeración', array[(r101->>'numero')::int, (r102->>'numero')::int, (r103->>'numero')::int], array[101,102,103]);
  perform pg_temp.verificar('totales', array[(r101->>'total')::numeric, (r102->>'total')::numeric, (r103->>'total')::numeric], array[208,216,80]::numeric[]);

  -- 3) Enrutamiento por área
  perform pg_temp.verificar('6 comandas', (select count(*)::int from comandas c2 join pedidos p on p.id = c2.pedido_id where not p.es_muestra), 6);
  for v in
    select co.area, pr.id as producto_id, sum(pi.cantidad)::int as n
    from comandas co
    join pedido_items pi on pi.pedido_id = co.pedido_id
    join productos pr on pr.id = pi.producto_id and pr.area = co.area
    group by 1, 2
  loop
    perform pg_temp.verificar('ruta ' || v.producto_id, v.area,
      case when v.producto_id in ('PROD-04','PROD-05') then 'Barra' else 'Cocina' end);
    perform pg_temp.verificar('unidades ' || v.producto_id, v.n,
      case v.producto_id when 'PROD-01' then 10 when 'PROD-03' then 6 when 'PROD-04' then 6 when 'PROD-05' then 4 end);
  end loop;

  -- Inventario completo (los 13)
  for v in
    select * from (values
      ('INS-01',440),('INS-02',3440),('INS-03',3720),('INS-04',44),('INS-05',1550),('INS-06',24),
      ('INS-07',1820),('INS-08',1580),('INS-09',470),('INS-10',3500),('INS-11',500),('INS-12',44),('INS-13',92)
    ) as e (id, stock)
  loop
    perform pg_temp.verificar('stock ' || v.id, (select stock from insumos where id = v.id), v.stock::numeric);
  end loop;
  perform pg_temp.verificar('alertas',
    (select array_agg(insumo_id order by insumo_id) from alertas_stock), array['INS-01','INS-11']);

  -- Ventas y utilidad estimada de los tres pedidos
  perform pg_temp.verificar('ventas', (select sum(ventas) from ventas_resumen where not es_muestra), 504::numeric);
  perform pg_temp.verificar('costo',  (select round(sum(costo), 2) from ventas_resumen where not es_muestra), 233.75);
  perform pg_temp.verificar('utilidad', (select round(sum(utilidad_estimada), 2) from ventas_resumen where not es_muestra), 270.25);

  -- Estados de comanda: avanzan en orden y el pedido pasa a Listo solo al final
  for c in select co.* from comandas co where co.pedido_id = (r101->>'pedido_id')::bigint order by co.area loop
    perform avanzar_comanda(c.id, 'Pendiente');
    perform avanzar_comanda(c.id, 'En preparación');
    if c.area = 'Barra' then
      perform pg_temp.verificar('pedido espera a Cocina',
        (select estado from pedidos where id = c.pedido_id), 'En preparación');
    end if;
  end loop;
  perform pg_temp.verificar('pedido 101 listo',
    (select estado from pedidos where id = (r101->>'pedido_id')::bigint), 'Listo');

  v_rechazado := false;
  begin
    perform avanzar_comanda((select min(id) from comandas where pedido_id = (r101->>'pedido_id')::bigint));
  exception when raise_exception then v_rechazado := true;
  end;
  perform pg_temp.verificar('no avanza más allá de Listo', v_rechazado, true);

  -- Stock insuficiente: no se guarda ni se descuenta nada
  v_rechazado := false;
  begin
    perform crear_pedido(m1, 'Mesa', '[{"producto_id":"PROD-05","cantidad":1},{"producto_id":"PROD-01","cantidad":4}]');
  exception when raise_exception then v_rechazado := true;
  end;
  perform pg_temp.verificar('rechaza sin stock', v_rechazado, true);
  perform pg_temp.verificar('soda intacta tras rechazo', (select stock from insumos where id = 'INS-12'), 44::numeric);
  perform pg_temp.verificar('sin pedido fantasma', (select max(numero) from pedidos), 103);

  -- Compras y mermas
  perform registrar_compra('INS-01', 1000);
  perform registrar_merma('INS-01', 40, 'Prueba');
  perform pg_temp.verificar('compra y merma', (select stock from insumos where id = 'INS-01'), 1400::numeric);

  -- Reinicio
  perform reiniciar_demo();
  perform pg_temp.verificar('reinicio: stock', (select count(*)::int from insumos where stock <> stock_inicial), 0);
  perform pg_temp.verificar('reinicio: precio carne', (select costo_unitario from insumos where id = 'INS-01'), 0.048::numeric);
  perform pg_temp.verificar('reinicio: solo ventas de muestra', (select count(*)::int from pedidos), 3);
  perform pg_temp.verificar('reinicio: historial', (select count(*)::int from precios_historicos), 9);
  perform pg_temp.verificar('reinicio: mermas', (select count(*)::int from mermas), 6);
end $$;

rollback;

select 'ESCENARIO OK: precios, márgenes, pedidos, comandas, stock, alertas y reinicio' as resultado;
