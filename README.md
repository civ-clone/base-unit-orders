# base-unit-orders

The orders a unit is given in any of the games: to move, attack, take a city, pillage, fortify, sleep, board a ship, go to a
tile, explore and so on. A set of rules lists the ones it has, in the order it offers them, and adds what it asks for beside.

```ts
import { alsoIf, ordersView, unitOrders } from '@civ-clone/base-unit-orders';
import Criterion from '@civ-clone/core-rule/Criterion';
import { actionRules } from '@civ-clone/base-unit-action-rules/lib/actionRules';

const view = ordersView(game),
  { rows } = unitOrders(game, { partnerOf, pillageable }, view);

game.rules.register(
  ...actionRules(
    'my-set-unit',
    [
      rows.move,
      alsoIf(rows.attack, new Criterion((unit, to) => mayAttackAgain(unit))),
      rows.captureCity,
      rows.fortify,
    ].map(view.asking),
    { ruleRegistry: game.rules }
  )
);
```

- `unitOrders(game, options, view)` returns a row for each order, the criteria they share (`criteria`), who a unit's move or
  pillaging would wrong (`partners`), and the `routePlanner` that `goto` uses, for orders that go the same way.
- The `options` are what differs from set to set: whose land it is, what can be pillaged, who defends a city, what a move is
  made into, what disbanding a unit is worth. Each has the usual answer where it isn't given, but for `partnerOf` and
  `pillageable`.
- `ordersView` has each order worked out from the units its player knows of, so that none gives away one that's hidden
  (`base-unit-seen`). Without it they go by every unit.
- `movedRules` is what follows from a move: who's aboard goes along, who's waiting is picked up, a treaty is broken.
- `isLandUnitAtSea` and `restow` are for units aboard a ship.

The order of a set's list matters: a computer player takes the first it's offered.
