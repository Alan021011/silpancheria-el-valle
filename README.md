# Silpanchería El Valle: Smart Restaurant Management

Hackathon Cochabamba 2026 prototype. **Work in progress, built during the event.**

## Problem
Many local restaurants in Cochabamba track orders, inventory and costs by hand or in scattered sheets. Owners do not know the real cost of each dish when supply prices change, run out of stock at peak hours, and cannot see daily waste.

## Solution (MVP scope)
One flow from order to cost:

1. **Waiter / Cashier:** takes dine-in or takeaway orders from the official menu and sees the total.
2. **Kitchen / Bar:** sees tickets split by area (dishes → Kitchen, drinks → Bar) and moves them Pending → In progress → Ready.
3. **Inventory and cost engine (deterministic, no AI):** deducts recipe quantities from stock, fires minimum-stock alerts and recalculates dish cost and margin when a supplier price changes.
4. **Admin:** sales, stock alerts, updated margins and AI recommendations that a human approves or rejects.

## Target users
Waiters, cashiers, kitchen and bar staff, and the owner/administrator of a small traditional restaurant in Cochabamba.

## Data
All data in [`data/`](data/) is the **official challenge dataset** provided by the organizers (synthetic business data, no personal data). See [`data/README.md`](data/README.md) for how ambiguities in the brief were interpreted.

## Tech stack
_To be defined._

## Install and run
_To be defined._

## Live demo script
The official test case lives in [`data/caso_practico.json`](data/caso_practico.json), with the expected results the app must reproduce:
- Beef (INS-01) price goes from 48.00 to 56.00 Bs/kg.
- Orders #101, #102 and #103 are placed.
- Expected: beef stock 440 g and orange stock 500 g (both alerts); new costs 12.52 / 17.00 / 10.43 Bs; total sales 504 Bs.

## AI usage declaration
See [`AI_USAGE.md`](AI_USAGE.md).
