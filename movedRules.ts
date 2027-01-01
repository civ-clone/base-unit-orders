import { Air, NavalTransport } from '@civ-clone/library-unit/Types';
import {
  Attack,
  Disembark,
  Move,
  SneakAttack,
} from '@civ-clone/library-unit/Actions';
import { isLandUnitAtSea, restow } from './sleepAboard';
import Action from '@civ-clone/core-unit/Action';
import AttackEndsTurn from '@civ-clone/base-unit-trait-attack-ends-turn/AttackEndsTurn';
import Criterion from '@civ-clone/core-rule/Criterion';
import Effect from '@civ-clone/core-rule/Effect';
import { Game } from '@civ-clone/core-game';
import High from '@civ-clone/core-rule/Priorities/High';
import Moved from '@civ-clone/core-unit/Rules/Moved';
import Sleeping from '@civ-clone/base-unit-action-sleep/Rules/Sleeping';
import Stowed from '@civ-clone/base-unit-action-embark/Busy/Stowed';
import Tile from '@civ-clone/core-world/Tile';
import Unit from '@civ-clone/core-unit/Unit';
import stepOf from '@civ-clone/base-unit-action-rules/lib/stepOf';

/** What differs from set to set in what a move brings about. */
export interface MovedOptions {
  /**
   * What an action with an enemy (a sneak attack, a trespass) does to the treaty with them. Without it, nothing is done.
   */
  breakPeace?: (unit: Unit, action: Action) => void;
  /** A unit with fewer moves left than this has none: 0.3, where a road is a third of a move. */
  spent?: number;
}

/** Whether `action` has an enemy: an attack, a capture or a trespass at peace. */
export const hasEnemy = (action: Action): boolean =>
  typeof (action as unknown as { enemy?: unknown }).enemy === 'function';

/**
 * What follows from a move in any of the games: it's told of, what's there is seen, a unit out of moves is done for the
 *  turn, a transport takes along who's aboard and picks up who's waiting, who leaves one is off its list, and a treaty an
 *  action breaks is broken. The rules' ids are `<prefix>:unit/moved/<what>`.
 */
export const movedRules = (
  prefix: string,
  {
    cities: cityRegistry,
    engine,
    transports: transportRegistry,
    units: unitRegistry,
  }: Pick<Game, 'cities' | 'engine' | 'transports' | 'units'>,
  { breakPeace, spent = 0.3 }: MovedOptions = {}
): Moved[] => {
  const id = (name: string): string => `${prefix}:unit/moved/${name}`,
    // Stows each of `units` aboard `transport`, as `Embark` and `LandAircraft` do, until it is full.
    collect = (transport: NavalTransport, units: Unit[]): void =>
      units.forEach((unit: Unit): void => {
        if (!transport.hasCapacity() || !transport.canStow(unit)) {
          return;
        }

        transport.stow(unit, unit.tile());

        unit.setBusy(new Stowed());
      }),
    // The transport's own units on the tile it has just moved onto, that aren't already aboard something.
    unitsToCollect = (transport: Unit, tile: Tile = transport.tile()): Unit[] =>
      unitRegistry
        .getByTile(tile)
        .filter(
          (unit: Unit): boolean =>
            unit !== transport &&
            unit.player() === transport.player() &&
            !transportRegistry.hasUnit(unit)
        ),
    // A transport's own move that took it onto a new tile (not one it was carried along on, and not an attack).
    transportMoved = [
      new Criterion((unit: Unit): boolean => unit instanceof NavalTransport),
      new Criterion(
        (unit: Unit, action: Action): boolean => stepOf(action) instanceof Move
      ),
      new Criterion(
        (unit: Unit, action: Action): boolean => action.to() === unit.tile()
      ),
    ],
    isOwnCity = (unit: Unit): boolean =>
      cityRegistry.getByTile(unit.tile())?.player() === unit.player();

  return [
    new Moved(
      id('emit'),
      new Effect((unit: Unit, action: Action): void => {
        engine.emit('unit:moved', unit, action);
      })
    ),
    new Moved(
      id('apply-visibility'),
      new Effect((unit: Unit): void => unit.applyVisibility())
    ),
    new Moved(
      id('end-moves-when-exhausted'),
      new Criterion((unit: Unit): boolean => unit.moves().value() < spent),
      new Effect((unit: Unit): void => {
        unit.moves().set(0);
        unit.setActive(false);
      })
    ),
    new Moved(
      // A transport leaving one of its player's cities takes only the units sentried aboard (`Stowed`, or `Sleeping`
      // as `moved/collect-sleeping` reads it), and the units sleeping in the city that it has room for, as in the original games:
      // the rest have orders of their own there, or none yet, and stay behind. At sea, all of its cargo goes with it. So does an aircraft aboard a
      // Carrier, awake or not: one aboard has no orders but to take off, which leaves it (`moved/take-off`).
      id('move-cargo'),
      new Criterion((unit: Unit): boolean => unit instanceof NavalTransport),
      new Criterion(
        (unit: Unit, action: Action): boolean => stepOf(action) instanceof Move
      ),
      new Effect((unit: Unit, action: Action): void => {
        const transport = unit as NavalTransport,
          leftPort =
            cityRegistry.getByTile(action.from())?.player() === unit.player();

        // Leaving port, the cargo given other orders there, or none yet, goes ashore first, so it doesn't take the room
        //  of the units sleeping there. Then the transport takes on those it can carry, so one put to sleep
        //  after the transport came in (or was built there) sails too: `collect-sleeping`
        //  only picks up those there when it arrives.
        if (leftPort) {
          transport
            .cargo()
            .filter(
              (cargo: Unit): boolean =>
                !(cargo instanceof Air) &&
                !(cargo.busy() instanceof Stowed) &&
                !(cargo.busy() instanceof Sleeping)
            )
            .forEach((cargo: Unit): void => {
              transport.unload(cargo);
            });

          collect(
            transport,
            unitsToCollect(transport, action.from()).filter(
              (tileUnit: Unit): boolean => tileUnit.busy() instanceof Sleeping
            )
          );
        }

        transport.cargo().forEach((cargo: Unit): void => {
          cargo.action(stepOf(action).forUnit(cargo));

          if (
            isLandUnitAtSea(cargo) &&
            transportRegistry.hasUnit(cargo) &&
            !(cargo.busy() instanceof Stowed)
          ) {
            restow(cargo);
          }
        });
      })
    ),
    // These two come after `move-cargo`, so a unit collected here isn't also sent along the move just made.
    new Moved(
      // A Carrier that moves onto its player's aircraft picks them up. Aircraft in a city have landed, so they're only
      // collected there if they are sleeping (`moved/collect-sleeping`).
      id('collect-aircraft'),
      ...transportMoved,
      new Criterion((unit: Unit): boolean => !isOwnCity(unit)),
      new Effect((unit: Unit): void =>
        collect(
          unit as NavalTransport,
          unitsToCollect(unit).filter(
            (tileUnit: Unit): boolean => tileUnit instanceof Air
          )
        )
      )
    ),
    new Moved(
      // A transport that moves into one of its player's cities picks up the units sleeping there.
      id('collect-sleeping'),
      ...transportMoved,
      new Criterion((unit: Unit): boolean => isOwnCity(unit)),
      new Effect((unit: Unit): void =>
        collect(
          unit as NavalTransport,
          unitsToCollect(unit).filter(
            (tileUnit: Unit): boolean => tileUnit.busy() instanceof Sleeping
          )
        )
      )
    ),
    new Moved(
      id('disembark'),
      new Criterion(
        (unit: Unit, action: Action): boolean =>
          stepOf(action) instanceof Disembark
      ),
      new Effect((unit: Unit): void => {
        const manifest = transportRegistry.getByUnit(unit);

        manifest.transport().unload(unit);

        transportRegistry.unregister(manifest);

        // Woken, as a unit that leaves a transport with a plain `Move` is (`moved/take-off`): asleep ashore, nothing
        //  would ever wake it.
        if (unit.busy() instanceof Stowed) {
          unit.setBusy();
        }
      })
    ),
    new Moved(
      // A unit can leave its transport with a plain `Move`, keeping its moves (`Disembark` would end its turn): an
      // aircraft taking off from a Carrier, or a unit walking off a ship in a city. Once it has left the transport's tile
      // it is no longer aboard. A Move that takes it along with the transport (`moved/move-cargo`) leaves it on the
      // transport's tile, so doesn't unload it.
      id('take-off'),
      new Criterion(
        (unit: Unit, action: Action): boolean => stepOf(action) instanceof Move
      ),
      // A `Disembark` is a `Move` too, and `moved/disembark` unloads it. Every rule's criteria are checked before any
      // effect runs, so without this the unit would still look aboard here.
      new Criterion(
        (unit: Unit, action: Action): boolean =>
          !(stepOf(action) instanceof Disembark)
      ),
      new Criterion((unit: Unit): boolean => transportRegistry.hasUnit(unit)),
      new Criterion(
        (unit: Unit): boolean =>
          transportRegistry.getByUnit(unit).transport().tile() !== unit.tile()
      ),
      new Effect((unit: Unit): void => {
        transportRegistry.getByUnit(unit).transport().unload(unit);

        if (unit.busy() instanceof Stowed) {
          unit.setBusy();
        }
      })
    ),

    new Moved(
      // A unit that `AttackEndsTurn` (a `Bomber`, which drops its whole payload in one attack) can't attack again until
      //  next turn.
      id('bomber/end-turn-after-attack'),
      new High(),
      new Criterion((unit: Unit): boolean => unit.hasTrait(AttackEndsTurn)),
      new Criterion(
        (unit: Unit, action: Action): boolean =>
          action instanceof Attack || action instanceof SneakAttack
      ),
      new Effect((unit: Unit): void => {
        unit.moves().set(0);
        unit.setActive(false);
      })
    ),

    ...(breakPeace === undefined
      ? []
      : [
          new Moved(
            id('break-peace-treaty'),
            // Any action with an enemy: a sneak attack or capture, or a Diplomat stealing or inciting at peace.
            new Criterion((unit: Unit, action: Action) => hasEnemy(action)),
            new Effect(breakPeace)
          ),
        ]),
  ];
};

export default movedRules;
