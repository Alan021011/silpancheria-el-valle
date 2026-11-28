-- Silpanchería El Valle · Núcleo de base de datos (Supabase / Postgres)
-- Pegar COMPLETO en Supabase > SQL Editor y ejecutar UNA vez, en un proyecto sin estas tablas.
-- Para volver al estado inicial después:  select reiniciar_demo();
--
-- Todo lo de este archivo es determinista (sin IA).
-- Dinero y cantidades en numeric (exacto). Redondeo solo al mostrar: 10.425 -> 10.43.

begin;

-- ===================================================================
-- 1. TABLAS
-- ===================================================================

create table proveedores (
  id     text primary key,
  nombre text not null
);

create table insumos (
  id              text primary key,
  nombre          text not null,
  unidad          text not null check (unidad in ('g', 'ml', 'unid')),
  proveedor_id    text not null references proveedores (id),
  costo_unitario  numeric(12,6) not null check (costo_unitario > 0),   -- precio vigente (Bs por g, ml o unid)
  precio_anterior numeric(12,6) not null check (precio_anterior > 0),  -- precio antes del último cambio
  costo_inicial   numeric(12,6) not null check (costo_inicial > 0),    -- para reiniciar la demo
  stock           numeric(14,3) not null check (stock >= 0),
  stock_inicial   numeric(14,3) not null check (stock_inicial >= 0),
  stock_minimo    numeric(14,3) not null check (stock_minimo >= 0)
);

create table productos (
  id           text primary key,
  nombre       text not null,
  categoria    text not null check (categoria in ('Platos', 'Bebidas')),
  area         text not null check (area in ('Cocina', 'Barra')),
  precio_venta numeric(10,2) not null check (precio_venta > 0),
  costo_base   numeric(10,2) not null  -- costo oficial publicado (referencia)
);

create table recetas (
  producto_id text not null references productos (id),
  insumo_id   text not null references insumos (id),
  cantidad    numeric(12,3) not null check (cantidad > 0),
  primary key (producto_id, insumo_id)
);

create table precios_historicos (
  id              bigint generated always as identity primary key,
  insumo_id       text not null references insumos (id),
  proveedor_id    text not null references proveedores (id),
  fecha           timestamptz not null default now(),
  precio_unitario numeric(12,6) not null check (precio_unitario > 0),
  observacion     text,
  es_semilla      boolean not null default false
);

create table mesas (
  id     bigint generated always as identity primary key,
  nombre text not null unique,
  codigo text not null unique check (codigo ~ '^[A-Z0-9]{4,8}$'),
  activa boolean not null default true
);

create table pedidos (
  id         bigint generated always as identity primary key,
  numero     integer not null unique,
  mesa_id    bigint references mesas (id),
  modalidad  text not null check (modalidad in ('Mesa', 'Para llevar')),
  estado     text not null default 'Pendiente'
             check (estado in ('Pendiente', 'En preparación', 'Listo', 'Entregado')),
  total      numeric(12,2) not null default 0,
  creado_en  timestamptz not null default now(),
  listo_en   timestamptz,
  es_muestra boolean not null default false,  -- ventas previas del paquete de datos
  check ((modalidad = 'Mesa') = (mesa_id is not null))
);

create table pedido_items (
  id              bigint generated always as identity primary key,
  pedido_id       bigint not null references pedidos (id) on delete cascade,
  producto_id     text not null references productos (id),
  cantidad        integer not null check (cantidad > 0),
  precio_unitario numeric(10,2) not null,
  costo_unitario  numeric(12,6) not null,  -- costo al momento de vender (incluye envase si es para llevar)
  unique (pedido_id, producto_id)
);

create table comandas (
  id               bigint generated always as identity primary key,
  pedido_id        bigint not null references pedidos (id) on delete cascade,
  area             text not null check (area in ('Cocina', 'Barra')),
  estado           text not null default 'Pendiente'
                   check (estado in ('Pendiente', 'En preparación', 'Listo')),
  hora_creada      timestamptz not null default now(),
  hora_preparacion timestamptz,
  hora_listo       timestamptz,
  unique (pedido_id, area)
);

create table mermas (
  id         bigint generated always as identity primary key,
  fecha      timestamptz not null default now(),
  insumo_id  text not null references insumos (id),
  cantidad   numeric(14,3) not null check (cantidad > 0),
  motivo     text not null,
  es_semilla boolean not null default false
);

create table compras (
  id             bigint generated always as identity primary key,
  fecha          timestamptz not null default now(),
  insumo_id      text not null references insumos (id),
  proveedor_id   text not null references proveedores (id),
  cantidad       numeric(14,3) not null check (cantidad > 0),
  costo_unitario numeric(12,6) not null check (costo_unitario > 0),
  total          numeric(12,2) not null
);

create table recomendaciones_ia (
  id                bigint generated always as identity primary key,
  tipo              text not null,
  texto_ia          text not null,
  regla_tradicional text not null,
  justificacion     text not null,
  estado            text not null default 'pendiente'
                    check (estado in ('pendiente', 'aprobada', 'rechazada')),
  nota_admin        text,
  fecha             timestamptz not null default now(),
  fuente            text not null default 'ia' check (fuente in ('ia', 'respaldo')),
  datos             jsonb not null default '{}'::jsonb  -- entrada, plan, métricas y avisos (trazabilidad)
);

create index on pedidos (creado_en);
create index on comandas (area, estado, hora_creada);
create index on precios_historicos (insumo_id, fecha);

-- ===================================================================
-- 2. DATOS SEMILLA (paquete oficial del reto)
-- ===================================================================

insert into proveedores (id, nombre) values
  ('PROV-01', 'Frigorífico del Valle'),
  ('PROV-02', 'Abarrotes Central'),
  ('PROV-03', 'Agrícola Quillacollo'),
  ('PROV-04', 'Avícola Tunari'),
  ('PROV-05', 'Panadería La Espiga'),
  ('PROV-06', 'Frutas del Trópico'),
  ('PROV-07', 'Embotelladora Boliviana'),
  ('PROV-08', 'EcoEmpaques SRL');

insert into insumos (id, nombre, unidad, proveedor_id, costo_unitario, precio_anterior, costo_inicial, stock, stock_inicial, stock_minimo)
select v.id, v.nombre, v.unidad, v.prov, v.costo, v.costo, v.costo, v.stock, v.stock, v.minimo
from (values
  ('INS-01', 'Carne de res (filete)',           'g',    'PROV-01', 0.0480, 2500, 1500),
  ('INS-02', 'Arroz blanco',                    'g',    'PROV-02', 0.0080, 5000, 2000),
  ('INS-03', 'Papa blanca',                     'g',    'PROV-03', 0.0060, 6000, 2500),
  ('INS-04', 'Huevo',                           'unid', 'PROV-04', 0.9000,   60,   24),
  ('INS-05', 'Pan molido',                      'g',    'PROV-05', 0.0140, 2000,  800),
  ('INS-06', 'Pan marraqueta',                  'unid', 'PROV-05', 1.2000,   30,   12),
  ('INS-07', 'Tomate',                          'g',    'PROV-03', 0.0080, 2500, 1000),
  ('INS-08', 'Cebolla roja',                    'g',    'PROV-03', 0.0070, 2000,  800),
  ('INS-09', 'Locoto',                          'g',    'PROV-03', 0.0150,  600,  200),
  ('INS-10', 'Aceite de fritura',               'ml',   'PROV-02', 0.0160, 4000, 1500),
  ('INS-11', 'Naranja para jugo',               'g',    'PROV-06', 0.0072, 3500, 2000),
  ('INS-12', 'Soda 500 ml',                     'unid', 'PROV-07', 4.5000,   48,   20),
  ('INS-13', 'Envase desechable (para llevar)', 'unid', 'PROV-08', 0.8000,  100,   30)
) as v (id, nombre, unidad, prov, costo, stock, minimo);

insert into productos (id, nombre, categoria, area, precio_venta, costo_base) values
  ('PROD-01', 'Silpancho Clásico Cochabambino',               'Platos',  'Cocina', 28.00, 11.40),
  ('PROD-02', 'Silpancho Especial (Doble Huevo y Extra Carne)','Platos',  'Cocina', 35.00, 15.40),
  ('PROD-03', 'Trancapecho (Silpancho en Pan)',               'Platos',  'Cocina', 22.00,  9.55),
  ('PROD-04', 'Jugo de Naranja Natural 400 ml',               'Bebidas', 'Barra',  10.00,  3.60),
  ('PROD-05', 'Soda 500 ml',                                  'Bebidas', 'Barra',   8.00,  4.50);

insert into recetas (producto_id, insumo_id, cantidad) values
  ('PROD-01','INS-01',140), ('PROD-01','INS-02',120), ('PROD-01','INS-03',180), ('PROD-01','INS-04',1),
  ('PROD-01','INS-05',30),  ('PROD-01','INS-07',50),  ('PROD-01','INS-08',30),  ('PROD-01','INS-09',10),
  ('PROD-01','INS-10',35),
  ('PROD-02','INS-01',200), ('PROD-02','INS-02',120), ('PROD-02','INS-03',180), ('PROD-02','INS-04',2),
  ('PROD-02','INS-05',40),  ('PROD-02','INS-07',50),  ('PROD-02','INS-08',30),  ('PROD-02','INS-09',10),
  ('PROD-02','INS-10',40),
  ('PROD-03','INS-06',1),   ('PROD-03','INS-01',110), ('PROD-03','INS-02',60),  ('PROD-03','INS-03',80),
  ('PROD-03','INS-04',1),   ('PROD-03','INS-05',25),  ('PROD-03','INS-07',30),  ('PROD-03','INS-08',20),
  ('PROD-03','INS-09',5),   ('PROD-03','INS-10',25),
  ('PROD-04','INS-11',500),
  ('PROD-05','INS-12',1);

-- Historial de precios. El alza a 0.0560 del 27/11 (PH-04) NO se precarga:
-- la registra el admin en vivo con actualizar_precio_insumo().
insert into precios_historicos (insumo_id, proveedor_id, fecha, precio_unitario, observacion, es_semilla) values
  ('INS-01','PROV-01','2026-11-06 12:00-04', 0.0460, 'Inicio de mes', true),
  ('INS-01','PROV-01','2026-11-13 12:00-04', 0.0480, 'Ajuste quincenal', true),
  ('INS-01','PROV-01','2026-11-20 12:00-04', 0.0480, 'Estable', true),
  ('INS-03','PROV-03','2026-11-10 12:00-04', 0.0055, null, true),
  ('INS-03','PROV-03','2026-11-20 12:00-04', 0.0060, null, true),
  ('INS-04','PROV-04','2026-11-12 12:00-04', 0.8500, null, true),
  ('INS-04','PROV-04','2026-11-22 12:00-04', 0.9000, null, true),
  ('INS-10','PROV-02','2026-11-15 12:00-04', 0.0160, null, true),
  ('INS-11','PROV-06','2026-11-15 12:00-04', 0.0072, null, true);

insert into mermas (fecha, insumo_id, cantidad, motivo, es_semilla) values
  ('2026-11-22 12:00-04','INS-07',250,'Tomate sobremaduro descartado en limpieza', true),
  ('2026-11-23 12:00-04','INS-08',180,'Descarte de capas externas dañadas', true),
  ('2026-11-24 12:00-04','INS-10',350,'Recambio de aceite quemado en freidora', true),
  ('2026-11-25 12:00-04','INS-04',  2,'Huevos quebrados durante recepción', true),
  ('2026-11-26 12:00-04','INS-11',400,'Naranjas con daño en cáscara', true),
  ('2026-11-27 12:00-04','INS-01',180,'Recorte de nervios y grasa no aprovechable', true);

insert into mesas (nombre, codigo) values
  ('Mesa 1','K7X2'), ('Mesa 2','M3QP'), ('Mesa 3','R9TD'),
  ('Mesa 4','W5HN'), ('Mesa 5','B8LC'), ('Mesa 6','F2JV');

-- Ventas previas (muestra). No descuentan stock: el stock inicial es el punto de partida.
-- Su costo se calcula con los precios iniciales.
insert into pedidos (numero, mesa_id, modalidad, estado, total, creado_en, listo_en, es_muestra) values
  ( 98, (select id from mesas where nombre='Mesa 2'), 'Mesa',        'Entregado', 76, '2026-11-27 13:10-04', '2026-11-27 13:10-04', true),
  ( 99, null,                                         'Para llevar', 'Entregado', 70, '2026-11-27 13:25-04', '2026-11-27 13:25-04', true),
  (100, (select id from mesas where nombre='Mesa 4'), 'Mesa',        'Entregado', 66, '2026-11-27 13:40-04', '2026-11-27 13:40-04', true);

insert into pedido_items (pedido_id, producto_id, cantidad, precio_unitario, costo_unitario)
select p.id, v.producto, v.cantidad, pr.precio_venta,
       (select sum(r.cantidad * i.costo_inicial) from recetas r join insumos i on i.id = r.insumo_id where r.producto_id = pr.id)
       + case when p.modalidad = 'Para llevar' and pr.categoria = 'Platos'
              then (select costo_inicial from insumos where id = 'INS-13') else 0 end
from (values (98,'PROD-01',2), (98,'PROD-04',2), (99,'PROD-02',2), (100,'PROD-03',3)) as v (numero, producto, cantidad)
join pedidos p on p.numero = v.numero
join productos pr on pr.id = v.producto;

-- ===================================================================
-- 3. FUNCIONES (reglas de negocio, deterministas)
-- ===================================================================

-- crear_pedido: UNA transacción. Si algo falla, no se guarda ni se descuenta nada.
--   p_mesa      id de mesas (null si es para llevar)
--   p_modalidad 'Mesa' | 'Para llevar'
--   p_items     [{"producto_id":"PROD-01","cantidad":6}, ...]
create function crear_pedido(p_mesa bigint, p_modalidad text, p_items jsonb)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_llevar   boolean;
  v_pedido   bigint;
  v_numero   integer;
  v_total    numeric;
  v_consumo  jsonb;
  v_faltantes text;
begin
  if p_modalidad is null or p_modalidad not in ('Mesa', 'Para llevar') then
    raise exception 'Modalidad inválida: use Mesa o Para llevar';
  end if;
  v_llevar := p_modalidad = 'Para llevar';
  if not v_llevar and not exists (select 1 from mesas where id = p_mesa and activa) then
    raise exception 'Mesa inexistente o desactivada';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'El pedido está vacío';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) e
    where coalesce(e->>'cantidad', '') !~ '^[1-9][0-9]{0,2}$'
       or not exists (select 1 from productos where id = e->>'producto_id')
  ) then
    raise exception 'Producto desconocido o cantidad inválida (entero de 1 a 999)';
  end if;

  -- Serializa pedidos simultáneos: numeración sin saltos y stock consistente.
  perform pg_advisory_xact_lock(hashtext('silpancheria_pedidos'));

  -- Consumo total del pedido: recetas + 1 envase por cada PLATO si es para llevar.
  with items as (
    select e->>'producto_id' as producto_id, sum((e->>'cantidad')::int) as cantidad
    from jsonb_array_elements(p_items) e group by 1
  ), consumo as (
    select r.insumo_id, r.cantidad * i.cantidad as cantidad
    from items i join recetas r using (producto_id)
    union all
    select 'INS-13', i.cantidad
    from items i join productos p on p.id = i.producto_id
    where v_llevar and p.categoria = 'Platos'
  )
  select jsonb_object_agg(insumo_id, total) into v_consumo
  from (select insumo_id, sum(cantidad) as total from consumo group by insumo_id) t;

  perform 1 from insumos where v_consumo ? id order by id for update;

  select string_agg(format('%s (hay %s %s, faltan %s)', nombre, trim_scale(stock), unidad,
                           trim_scale((v_consumo->>id)::numeric - stock)), '; ' order by id)
  into v_faltantes
  from insumos
  where v_consumo ? id and stock < (v_consumo->>id)::numeric;

  if v_faltantes is not null then
    raise exception 'Stock insuficiente: %', v_faltantes;
  end if;

  update insumos set stock = stock - (v_consumo->>id)::numeric where v_consumo ? id;

  select coalesce(max(numero), 0) + 1 into v_numero from pedidos;

  insert into pedidos (numero, mesa_id, modalidad)
  values (v_numero, case when v_llevar then null else p_mesa end, p_modalidad)
  returning id into v_pedido;

  insert into pedido_items (pedido_id, producto_id, cantidad, precio_unitario, costo_unitario)
  select v_pedido, p.id, i.cantidad, p.precio_venta,
         (select sum(r.cantidad * s.costo_unitario) from recetas r join insumos s on s.id = r.insumo_id where r.producto_id = p.id)
         + case when v_llevar and p.categoria = 'Platos'
                then (select costo_unitario from insumos where id = 'INS-13') else 0 end
  from (
    select e->>'producto_id' as producto_id, sum((e->>'cantidad')::int) as cantidad
    from jsonb_array_elements(p_items) e group by 1
  ) i
  join productos p on p.id = i.producto_id;

  update pedidos
  set total = (select sum(cantidad * precio_unitario) from pedido_items where pedido_id = v_pedido)
  where id = v_pedido
  returning total into v_total;

  -- Una comanda por área presente en el pedido.
  insert into comandas (pedido_id, area)
  select distinct v_pedido, p.area
  from pedido_items pi join productos p on p.id = pi.producto_id
  where pi.pedido_id = v_pedido;

  return jsonb_build_object('pedido_id', v_pedido, 'numero', v_numero, 'total', v_total);
end $$;

-- avanzar_comanda: solo Pendiente -> En preparación -> Listo. Nunca retrocede.
-- p_estado_actual (opcional) evita que un doble clic o dos pantallas salten dos pasos.
create function avanzar_comanda(p_id bigint, p_estado_actual text default null)
returns comandas
language plpgsql security definer set search_path = public
as $$
declare
  v_pedido bigint;
  v_comanda comandas;
begin
  select pedido_id into v_pedido from comandas where id = p_id;
  if v_pedido is null then
    raise exception 'Comanda no encontrada';
  end if;
  -- Bloquea el pedido: si Cocina y Barra terminan a la vez, el pedido igual pasa a Listo.
  perform 1 from pedidos where id = v_pedido for update;
  select * into v_comanda from comandas where id = p_id for update;

  if p_estado_actual is not null and v_comanda.estado <> p_estado_actual then
    raise exception 'La comanda ya cambió a "%"', v_comanda.estado;
  end if;

  if v_comanda.estado = 'Pendiente' then
    update comandas set estado = 'En preparación', hora_preparacion = now()
    where id = p_id returning * into v_comanda;
  elsif v_comanda.estado = 'En preparación' then
    update comandas set estado = 'Listo', hora_listo = now()
    where id = p_id returning * into v_comanda;
  else
    raise exception 'La comanda ya está Lista';
  end if;

  if not exists (select 1 from comandas where pedido_id = v_pedido and estado <> 'Listo') then
    update pedidos set estado = 'Listo', listo_en = now() where id = v_pedido;
  else
    update pedidos set estado = 'En preparación' where id = v_pedido;
  end if;

  return v_comanda;
end $$;

-- actualizar_precio_insumo: p_precio en Bs por g, ml o unidad (56 Bs/kg = 0.056).
create function actualizar_precio_insumo(p_insumo text, p_precio numeric)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_insumo insumos;
begin
  if p_precio is null or p_precio <= 0 or p_precio >= 100000 or round(p_precio, 6) <= 0 then
    raise exception 'Precio inválido';
  end if;
  select * into v_insumo from insumos where id = p_insumo for update;
  if not found then
    raise exception 'Insumo desconocido: %', p_insumo;
  end if;
  if v_insumo.costo_unitario = round(p_precio, 6) then
    raise exception 'El precio nuevo es igual al vigente';
  end if;
  update insumos set precio_anterior = costo_unitario, costo_unitario = p_precio where id = p_insumo;
  insert into precios_historicos (insumo_id, proveedor_id, precio_unitario, observacion)
  values (p_insumo, v_insumo.proveedor_id, p_precio, 'Actualizado por el administrador');
end $$;

-- registrar_compra: suma stock. No cambia el precio vigente (eso es actualizar_precio_insumo).
create function registrar_compra(p_insumo text, p_cantidad numeric, p_costo_unitario numeric default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_insumo insumos;
  v_costo numeric;
begin
  if p_cantidad is null or round(p_cantidad, 3) <= 0 or p_cantidad > 1000000 then
    raise exception 'Cantidad inválida';
  end if;
  select * into v_insumo from insumos where id = p_insumo for update;
  if not found then
    raise exception 'Insumo desconocido: %', p_insumo;
  end if;
  v_costo := coalesce(p_costo_unitario, v_insumo.costo_unitario);
  update insumos set stock = stock + p_cantidad where id = p_insumo;
  insert into compras (insumo_id, proveedor_id, cantidad, costo_unitario, total)
  values (p_insumo, v_insumo.proveedor_id, p_cantidad, v_costo, p_cantidad * v_costo);
end $$;

-- registrar_merma: resta stock (nunca queda negativo).
create function registrar_merma(p_insumo text, p_cantidad numeric, p_motivo text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_stock numeric;
begin
  if p_cantidad is null or round(p_cantidad, 3) <= 0 then
    raise exception 'Cantidad inválida';
  end if;
  if coalesce(trim(p_motivo), '') = '' then
    raise exception 'Falta el motivo de la merma';
  end if;
  select stock into v_stock from insumos where id = p_insumo for update;
  if not found then
    raise exception 'Insumo desconocido: %', p_insumo;
  end if;
  if p_cantidad > v_stock then
    raise exception 'La merma supera el stock disponible (%)', trim_scale(v_stock);
  end if;
  update insumos set stock = stock - p_cantidad where id = p_insumo;
  insert into mermas (insumo_id, cantidad, motivo) values (p_insumo, p_cantidad, trim(p_motivo));
end $$;

-- Aprobar o rechazar una recomendación. Solo registra la decisión: no mueve stock ni precios.
create function revisar_recomendacion(p_id bigint, p_estado text, p_nota text default null)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if p_estado is null or p_estado not in ('aprobada', 'rechazada') then
    raise exception 'Decisión inválida';
  end if;
  update recomendaciones_ia set estado = p_estado, nota_admin = nullif(trim(p_nota), '')
  where id = p_id and estado = 'pendiente';
  if not found then
    raise exception 'La recomendación no existe o ya fue revisada';
  end if;
end $$;

-- reiniciar_demo: stock y precios iniciales; borra todo lo creado en vivo.
-- No toca el catálogo ni las mesas (los códigos QR/NFC siguen válidos).
-- (Los "where true" son necesarios: Supabase bloquea delete/update sin where.)
create function reiniciar_demo()
returns void
language plpgsql security definer set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(hashtext('silpancheria_pedidos'));
  delete from pedidos where not es_muestra;
  delete from recomendaciones_ia where true;
  delete from compras where true;
  delete from mermas where not es_semilla;
  delete from precios_historicos where not es_semilla;
  update insumos set stock = stock_inicial, costo_unitario = costo_inicial, precio_anterior = costo_inicial where true;
end $$;

-- ===================================================================
-- 4. VISTAS
-- ===================================================================

-- Costo actual = suma(receta x precio vigente). Costo anterior = con el precio previo de cada insumo.
-- Los valores vienen redondeados para mostrar; el cálculo interno es exacto.
create view margenes with (security_invoker = true) as
with costos as (
  select p.id, p.nombre, p.area, p.precio_venta, p.costo_base,
         sum(r.cantidad * i.costo_unitario)  as actual,
         sum(r.cantidad * i.precio_anterior) as anterior
  from productos p
  join recetas r on r.producto_id = p.id
  join insumos i on i.id = r.insumo_id
  group by p.id
)
select id as producto_id, nombre, area, precio_venta, costo_base,
       round(anterior, 2) as costo_anterior,
       round(actual, 2)   as costo_actual,
       round(round(actual, 2) - round(anterior, 2), 2) as diferencia_costo,
       round((precio_venta - anterior) / precio_venta * 100, 1) as margen_anterior,
       round((precio_venta - actual)   / precio_venta * 100, 1) as margen_actual,
       actual as costo_actual_exacto
from costos;

create view alertas_stock with (security_invoker = true) as
select i.id as insumo_id, i.nombre, i.unidad, i.stock, i.stock_minimo,
       i.stock_minimo - i.stock as faltante,
       i.proveedor_id, p.nombre as proveedor
from insumos i join proveedores p on p.id = i.proveedor_id
where i.stock < i.stock_minimo;

-- Una fila por día (hora de Bolivia), producto y modalidad.
-- Utilidad estimada = ventas - costo de insumos y envases (no incluye sueldos, alquiler ni gas).
create view ventas_resumen with (security_invoker = true) as
select (pe.creado_en at time zone 'America/La_Paz')::date as dia,
       pe.modalidad, pr.id as producto_id, pr.nombre as producto, pe.es_muestra,
       sum(pi.cantidad)::int                                     as unidades,
       sum(pi.cantidad * pi.precio_unitario)                     as ventas,
       sum(pi.cantidad * pi.costo_unitario)                      as costo,
       sum(pi.cantidad * (pi.precio_unitario - pi.costo_unitario)) as utilidad_estimada
from pedidos pe
join pedido_items pi on pi.pedido_id = pe.id
join productos pr on pr.id = pi.producto_id
group by 1, 2, 3, 4, 5;

-- ===================================================================
-- 5. SEGURIDAD
-- ===================================================================
-- La clave pública (anon) puede LEER lo operativo y llamar solo a crear_pedido.
-- El resto de funciones las llama el servidor (service_role) después de comprobar
-- el rol del usuario. Nadie escribe directamente en las tablas con la clave pública.

do $$
declare t text;
begin
  foreach t in array array['proveedores','insumos','productos','recetas','precios_historicos','mesas',
                           'pedidos','pedido_items','comandas','mermas','compras','recomendaciones_ia']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on %I to service_role', t);
    if t not in ('compras', 'recomendaciones_ia') then
      execute format('create policy lectura_publica on %I for select to anon, authenticated using (true)', t);
      execute format('grant select on %I to anon, authenticated', t);
    end if;
  end loop;
end $$;

grant select on margenes, alertas_stock, ventas_resumen to anon, authenticated, service_role;

-- Postgres y Supabase dan EXECUTE por defecto: hay que quitarlo explícitamente.
revoke all on function
  crear_pedido(bigint, text, jsonb), avanzar_comanda(bigint, text),
  actualizar_precio_insumo(text, numeric), registrar_compra(text, numeric, numeric),
  registrar_merma(text, numeric, text), revisar_recomendacion(bigint, text, text), reiniciar_demo()
  from public, anon, authenticated;
grant execute on function
  crear_pedido(bigint, text, jsonb), avanzar_comanda(bigint, text),
  actualizar_precio_insumo(text, numeric), registrar_compra(text, numeric, numeric),
  registrar_merma(text, numeric, text), revisar_recomendacion(bigint, text, text), reiniciar_demo()
  to service_role;
grant execute on function crear_pedido(bigint, text, jsonb) to anon;

-- ===================================================================
-- 6. REALTIME
-- ===================================================================
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table comandas;
  end if;
end $$;

commit;
