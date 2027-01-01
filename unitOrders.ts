import {
  AbortMove,
  Activate,
  Attack,
  Automate,
  CaptureCity,
  Disembark,
  Embark,
  Explore,
  Fortify,
  FoundCity,
  GoTo,
  JoinCity,
  Move,
  NoOrders,
  Pillage,
  SetHomeCity,
  Sleep,
  SneakAttack,
  SneakCaptureCity,
  SneakMove,
  SneakPillage,
} from '@civ-clone/library-unit/Actions';
import {
  Land as LandUnit,
  NavalTransport,
} from '@civ-clone/library-unit/Types';
import { NamedRow } from '@civ-clone/base-unit-action-rules/lib/actionRules';
import { OrdersView } from './ordersView';
import { Sleep as SleepAboard, isLandUnitAtSea } from './sleepAboard';
import {
  TreatyLevel,
  hasTreatyLevel,
} from '@civ-clone/base-diplomacy/lib/treatyLevel';
import {
  attackCriteria as buildAttackCriteria,
  captureCityCriteria as buildCaptureCityCriteria,
} from '@civ-clone/base-unit-action-rules/lib/criteria/attack';
import {
  hasMovesLeft,
  isNeighbouringTile,
} from '@civ-clone/core-unit/Rules/Action';
import { heldBy, holderOf } from '@civ-clone/core-territory/TileOwner';
import partnerCriteria, {
  PartnerOf,
} from '@civ-clone/base-unit-action-rules/lib/criteria/partners';
import City from '@civ-clone/core-city/City';
import Criterion from '@civ-clone/core-rule/Criterion';
import Disband from '@civ-clone/base-unit-action-disband/Disband';
import { Game } from '@civ-clone/core-game';
import { ITransport } from '@civ-clone/core-unit-transport/Transport';
import IgnoresZoneOfControl from '@civ-clone/base-unit-trait-ignores-zone-of-control/IgnoresZoneOfControl';
import { Land } from '@civ-clone/core-terrain/Types';
import LandAircraft from '@civ-clone/base-unit-action-land-aircraft/LandAircraft';
import MayEnterLand from '@civ-clone/base-diplomacy/Rules/MayEnterLand';
import NonCombatant from '@civ-clone/base-unit-trait-non-combatant/NonCombatant';
import { Peace } from '@civ-clone/library-diplomacy/Declarations';
import Player from '@civ-clone/core-player/Player';
import RoutePlanner from '@civ-clone/base-unit-action-rules/lib/RoutePlanner';
import Stowed from '@civ-clone/base-unit-action-embark/Busy/Stowed';
import Tile from '@civ-clone/core-world/Tile';
import TileImprovement from '@civ-clone/core-tile-improvement/TileImprovement';
import Unit from '@civ-clone/core-unit/Unit';
import UnitAction from '@civ-clone/core-unit/Action';
import { UnitRegistry } from '@civ-clone/core-unit/UnitRegistry';
import Unload from '@civ-clone/base-unit-action-unload/Unload';
import buildPillageCriteria from '@civ-clone/base-unit-action-rules/lib/criteria/pillage';
import { canEnterCriterion } from '@civ-clone/core-unit/Rules/CanEnter';
import domainMoveCriteria from '@civ-clone/base-unit-action-rules/lib/criteria/move';
import { isA } from '@civ-clone/core-unit/traits';
import { joinableCity } from '@civ-clone/base-unit-action-join-city/joinableCity';
import landing from '@civ-clone/base-unit-action-rules/lib/criteria/landing';
import mayBePillaged from '@civ-clone/base-unit-action-pillage/lib/mayBePillaged';
import mayEnterLand from '@civ-clone/base-diplomacy/lib/mayEnterLand';
import orders from '@civ-clone/base-unit-action-rules/lib/criteria/orders';
import peaceCriteria from '@civ-clone/base-unit-action-rules/lib/criteria/peace';
import transport from '@civ-clone/base-unit-action-rules/lib/criteria/transport';
import zoneOfControl from '@civ-clone/base-zone-of-control/lib/zoneOfControl';

/** What a set of rules says of its orders that the rest can't be worked out without, and what it changes. */
export interface UnitOrdersOptions {
  /**
   * The player `unit` has a treaty with whose land `tile` is, or `null`: moving onto it, or pillaging it, breaks the
   *  treaty.
   */
  partnerOf: PartnerOf;
  /** Whether the set has `improvement` pillaged. An add-on's is for its `Pillageable` rules to say. */
  pillageable: (improvement: TileImprovement) => boolean;
  /** Who has to be beaten before a city is taken. By default everybody in it. */
  defends?: (unit: Unit) => boolean;
  /** Who may pillage, where and what, in place of the usual criteria for it. */
  pillageCriteria?: Criterion[];
  /** Whose land pillaging `tile` damages: by default its holder's, or that of whoever let the unit in. */
  pillagedPartnerOf?: PartnerOf;
  /** Whether nobody minds `unit` on their land. By default everybody is minded. */
  isHarmless?: (unit: Unit) => boolean;
  /** Whether nobody would know whose `unit` was, so that attacking `to` breaks no treaty. */
  unnoticed?: (unit: Unit, to: Tile) => boolean;
  /** What a move is made into, such as one that stops at what it runs into. */
  stepping?: (action: UnitAction) => UnitAction;
  /** What a city gets towards what it's building when `unit` is disbanded there. */
  disbandProduction?: (unit: Unit) => number | null;
  /** What stops a land unit next to an enemy, or nothing, in a set without zones of control. */
  zoneOfControl?: Criterion;
}

/** The criteria the orders share, for a set to add to or to make orders of its own with. */
export interface OrderCriteria {
  attack: Criterion[];
  captureCity: Criterion[];
  move: Criterion[];
  pillage: Criterion[];
  landing: Criterion[];
  /** Not on a city's tile. */
  notInCity: Criterion;
  /** Not a land unit at sea, aboard a transport. */
  notAtSea: Criterion;
}

export type OrderName = keyof ReturnType<typeof unitOrders>['rows'];

/**
 * The orders a unit is given in any of the games: to move, attack, take a city, pillage, fortify, sleep, board a ship and
 *  so on, each as a row for `actionRules`. A set lists the ones it has in the order it offers them (a computer player
 *  takes the first it's offered), and changes one with `alsoIf`, or by spreading it into another.
 *
 * `game.units` are all there are. Where some can be hidden, list the rows through `ordersView`'s `asking`.
 */
export const unitOrders = (
  game: Game,
  {
    partnerOf,
    pillageable,
    pillagedPartnerOf: givenPillagedPartnerOf,
    defends,
    pillageCriteria: givenPillageCriteria,
    isHarmless = (): boolean => false,
    unnoticed = (): boolean => false,
    stepping = (action: UnitAction): UnitAction => action,
    disbandProduction,
    zoneOfControl: givenZoneOfControl,
  }: UnitOrdersOptions,
  { units: unitRegistry, knownTo }: OrdersView = {
    units: game.units,
    knownTo: () => game.units,
  }
) => {
  const {
    cityGrowth: cityGrowthRegistry,
    cityNames: cityNameRegistry,
    cities: cityRegistry,
    engine,
    interactions: interactionRegistry,
    pathFinders: pathFinderRegistry,
    rules: ruleRegistry,
    strategies: strategyRegistry,
    strategyNotes: strategyNoteRegistry,
    tileImprovements: tileImprovementRegistry,
    transports: transportRegistry,
    turn,
    unitImprovements: unitImprovementRegistry,
    workedTiles: workedTileRegistry,
  } = game;

  // Where an aircraft moving onto `to` would land, for `land-aircraft`.
  const { landsInCity, landingTransport, canLandAircraft } = landing({
    cityRegistry,
    unitRegistry,
  });

  // The routes the `goto`, `road-to` and `railroad-to` criteria find, kept for the actions their effects build
  // Every action's criteria are validated before any effect runs, so `goto` comes before
  //  `road-to` and `railroad-to`, which reuse its route.
  const routePlanner = new RoutePlanner({
    engine,
    pathFinderRegistry,
    ruleRegistry,
    strategyNoteRegistry,
  });

  const { allPeaceExpired, allAtPeace, ownerPeaceExpired, peaceWithOwner } =
      peaceCriteria({ cityRegistry, interactionRegistry, unitRegistry }),
    attackCriteria = buildAttackCriteria({ cityRegistry, unitRegistry }),
    captureCityCriteria = buildCaptureCityCriteria({
      cityRegistry,
      ruleRegistry,
      unitRegistry:
        defends === undefined
          ? unitRegistry
          : ({
              getByTile: (tile: Tile): Unit[] =>
                unitRegistry.getByTile(tile).filter(defends),
            } as UnitRegistry),
    });

  const isLetIn = (unit: Unit, tile: Tile): boolean => {
      const partner = partnerOf(unit, tile);

      return (
        partner !== null && mayEnterLand({ ruleRegistry }, unit, tile, partner)
      );
    },
    // `onPartnersLand` is the first of their actions' criteria: it's the cheap one that rules most tiles out (most
    //  tiles aren't worked).
    { movePartner, onPartnersLand, offPartnersLand } = partnerCriteria(
      {
        // Our own units on the tile already let another follow them without asking, but not one that was let in: a
        //  Settlers a rule lets onto a partner's land doesn't bring an army in after it, and nor do Workers, who need
        //  nobody's leave.
        unitRegistry: {
          getByTile: (tile: Tile): Unit[] =>
            unitRegistry
              .getByTile(tile)
              .filter((unit) => !isHarmless(unit) && !isLetIn(unit, tile)),
        } as UnitRegistry,
      },
      // One that a rule lets in breaks no treaty by walking there.
      (unit: Unit, tile: Tile): Player | null =>
        isLetIn(unit, tile) ? null : partnerOf(unit, tile)
    ),
    // Whose land pillaging `tile` damages. A city stops working a tile as another player's unit gets there, so one that
    //  was let in (`MayEnterLand`), its peace unbroken, would pillage it as nobody's: it's still the land of whoever
    //  let it in, where one of their cities could work it and no one else's could.
    ownPillagedPartnerOf = (unit: Unit, tile: Tile): Player | null => {
      const partner = partnerOf(unit, tile);

      if (
        partner !== null ||
        holderOf(tile) !== null ||
        unit.hasTrait(NonCombatant) ||
        workedTileRegistry.getByTile(tile) !== null ||
        ruleRegistry.get(MayEnterLand).length === 0
      ) {
        return partner;
      }

      const owners = new Set(
          cityRegistry
            // With borders (core-territory), a city's land is what it holds.
            .filter(
              (city: City): boolean =>
                !city.destroyed() &&
                heldBy(city) === null &&
                city.tiles().includes(tile)
            )
            .map((city: City): Player => city.player())
        ),
        [owner] = owners;

      return owners.size === 1 &&
        owner !== unit.player() &&
        hasTreatyLevel(
          { interactionRegistry },
          unit.player(),
          owner,
          TreatyLevel.Peace
        ) &&
        mayEnterLand({ ruleRegistry }, unit, tile, owner)
        ? owner
        : null;
    },
    pillagedPartnerOf = givenPillagedPartnerOf ?? ownPillagedPartnerOf,
    { pillagingPartnersLand, notPillagingPartnersLand } = partnerCriteria(
      { unitRegistry },
      pillagedPartnerOf
    );

  const pillageCriteria =
      givenPillageCriteria ??
      buildPillageCriteria(
        { tileImprovementRegistry },
        mayBePillaged(ruleRegistry, pillageable)
      ),
    // Never on a city's tile.
    notInCity = new Criterion(
      (unit: Unit, to: Tile): boolean => cityRegistry.getByTile(to) === null
    ),
    // This is analogous to the original Civilization unit adjacency rules.
    // You may only move your `Unit` to the `Tile` if...
    moveCriteria = domainMoveCriteria(
      { cityRegistry, ruleRegistry, unitRegistry },
      givenZoneOfControl ??
        zoneOfControl(unitRegistry, {
          exemptMovers: [
            // ...it's not a `LandUnit` (`Air`, and `Naval` `Unit`s can ignore adjacency `Rule`s)...
            (unit: Unit, to: Tile, from: Tile): boolean => !isA(unit, LandUnit),
            // ...it ignores zones of control...
            (unit: Unit, to: Tile): boolean =>
              unit.hasTrait(IgnoresZoneOfControl),
          ],
          // ...there's not an enemy `Unit` adjacent to the current `Tile` and also the target `Tile`...
          exerts: (tileUnit: Unit, unit: Unit): boolean =>
            isA(tileUnit, LandUnit) &&
            // Ignore `LandUnit`s in `Transport` on `Water`
            tileUnit.tile().terrain() instanceof Land &&
            tileUnit.player() !== unit.player(),
          exemptMoves: [
            // ...unless you're moving to a `Tile` that already has one of your `Unit`s on...
            (unit: Unit, to: Tile, from: Tile): boolean =>
              unitRegistry
                .getByTile(to)
                .filter(
                  (tileUnit: Unit): boolean =>
                    tileUnit.player() === unit.player()
                ).length > 0,
            // ...or to, or from, one of your `City`s.
            (unit: Unit, to: Tile, from: Tile): boolean =>
              [from, to]
                .map((tile) => cityRegistry.getByTile(tile))
                .some(
                  (city) =>
                    city instanceof City && city.player() === unit.player()
                ),
          ],
        })
    );

  const {
      fortifyCriteria,
      sleepCriteria,
      activateCriteria,
      disbandCriteria,
      noOrdersCriteria,
      foundCityCriteria,
      joinCityCriteria,
      setHomeCityCriteria,
      exploreCriteria,
      automateCriteria,
    } = orders({ cityRegistry, ruleRegistry, unitImprovementRegistry }),
    { embarkCriteria, disembarkCriteria, unloadCriteria } = transport({
      ruleRegistry,
      transportRegistry,
      unitRegistry,
    }),
    // Not a land unit at sea, aboard a transport.
    notAtSea = new Criterion(
      (unit: Unit, to: Tile, from: Tile = unit.tile()): boolean =>
        !isLandUnitAtSea(unit, from)
    );

  const landingCriteria = [
      ...disembarkCriteria,
      new Criterion((unit: Unit, to: Tile): boolean =>
        unitRegistry
          .getByTile(to)
          .every(
            (tileUnit: Unit): boolean => tileUnit.player() === unit.player()
          )
      ),
      new Criterion((unit: Unit, to: Tile): boolean => {
        const city = cityRegistry.getByTile(to);

        return city === null || city.player() === unit.player();
      }),
    ],
    // Off onto territory a treaty partner holds (core-territory), in a game with borders. Elsewhere a landing is free,
    //  as it was, on a partner's worked and improved land too.
    trespassesOnHeld = (unit: Unit, to: Tile, from: Tile): boolean =>
      holderOf(to) !== null && movePartner(unit, to, from) !== null,
    offHeldLand = new Criterion(
      (unit: Unit, to: Tile, from: Tile = unit.tile()): boolean =>
        !trespassesOnHeld(unit, to, from)
    ),
    // Only from sea: in port a unit aboard can walk ashore, which `sneak-move` and `abort-move` ask about already.
    ontoHeldLand = new Criterion(
      (unit: Unit, to: Tile, from: Tile = unit.tile()): boolean =>
        !from.isLand() && trespassesOnHeld(unit, to, from)
    ),
    sneakAshore = (
      unit: Unit,
      to: Tile,
      from: Tile = unit.tile()
    ): UnitAction =>
      new SneakMove(
        from,
        to,
        unit,
        movePartner(unit, to, from)!,
        ruleRegistry,
        transportRegistry.getByUnit(unit).transport()
      ) as UnitAction;

  return {
    criteria: {
      attack: attackCriteria,
      captureCity: captureCityCriteria,
      move: moveCriteria,
      pillage: pillageCriteria,
      landing: landingCriteria,
      notInCity,
      notAtSea,
    } as OrderCriteria,
    rows: {
      landAircraft: {
        name: 'land-aircraft',
        criteria: [
          isNeighbouringTile,
          hasMovesLeft,
          new Criterion((unit: Unit, to: Tile): boolean =>
            canLandAircraft(unit, to)
          ),
          new Criterion((unit: Unit, to: Tile): boolean =>
            unitRegistry
              .getByTile(to)
              .every(
                (tileUnit: Unit): boolean => tileUnit.player() === unit.player()
              )
          ),
          // An add-on's `CanEnter` rules can keep it off the square, as they do a move.
          canEnterCriterion(ruleRegistry),
        ],
        effect: (unit: Unit, to: Tile, from: Tile = unit.tile()): UnitAction =>
          new LandAircraft(
            from,
            to,
            unit,
            // A city with a Carrier in it: land in the city.
            landsInCity(unit, to) ? null : landingTransport(unit, to),
            ruleRegistry
          ) as UnitAction,
      },
      move: {
        name: 'move',
        criteria: [...moveCriteria, offPartnersLand],
        effect: (unit: Unit, to: Tile, from: Tile = unit.tile()): UnitAction =>
          stepping(new Move(from, to, unit, ruleRegistry) as UnitAction),
      },
      sneakMove: {
        name: 'sneak-move',
        criteria: [onPartnersLand, ...moveCriteria],
        effect: (unit: Unit, to: Tile, from: Tile = unit.tile()): UnitAction =>
          stepping(
            new SneakMove(
              from,
              to,
              unit,
              movePartner(unit, to, from)!,
              ruleRegistry
            ) as UnitAction
          ),
      },
      abortMove: {
        name: 'abort-move',
        criteria: [onPartnersLand, ...moveCriteria],
        effect: (unit: Unit, to: Tile, from: Tile = unit.tile()): UnitAction =>
          new AbortMove(
            from,
            to,
            unit,
            movePartner(unit, to, from)!,
            ruleRegistry
          ) as UnitAction,
      },
      attack: {
        name: 'attack',
        criteria: [
          ...attackCriteria,
          new Criterion(
            (unit: Unit, to: Tile, from: Tile = unit.tile()): boolean =>
              unnoticed(unit, to) || allPeaceExpired.validate(unit, to, from)
          ),
        ],
        effect: (unit: Unit, to: Tile, from: Tile = unit.tile()): UnitAction =>
          new Attack(from, to, unit, ruleRegistry, knownTo(unit), game.rng),
      },
      sneakAttack: {
        name: 'sneak-attack',
        criteria: [
          ...attackCriteria,
          allAtPeace,
          new Criterion(
            (unit: Unit, to: Tile): boolean => !unnoticed(unit, to)
          ),
        ],
        effect: (
          unit: Unit,
          to: Tile,
          from: Tile = unit.tile()
        ): UnitAction => {
          const enemies = Array.from(
            new Set(
              unitRegistry
                .getByTile(to)
                .filter((tileUnit) =>
                  interactionRegistry
                    .getByPlayers(unit.player(), tileUnit.player())
                    .some(
                      (interaction): interaction is Peace =>
                        interaction instanceof Peace && interaction.active()
                    )
                )
                .map((unit) => unit.player())
            )
          );

          if (enemies.length > 1) {
            console.warn('Multiple targets for declaring war:');
            console.warn(enemies);
            console.warn('core-unit/Rules/Unit/action.ts');
          }

          return new SneakAttack(
            from,
            to,
            unit,
            enemies[0],
            ruleRegistry,
            knownTo(unit)
          ) as UnitAction;
        },
      },
      captureCity: {
        name: 'capture-city',
        criteria: [...captureCityCriteria, ownerPeaceExpired],
        effect: (
          unit: Unit,
          to: Tile,
          from: Tile = unit.tile()
        ): UnitAction => {
          const city = cityRegistry.getByTile(to)!;

          return new CaptureCity(
            from,
            to,
            unit,
            city,
            ruleRegistry
          ) as UnitAction;
        },
      },
      sneakCaptureCity: {
        name: 'sneak-capture-city',
        criteria: [...captureCityCriteria, peaceWithOwner],
        effect: (
          unit: Unit,
          to: Tile,
          from: Tile = unit.tile()
        ): UnitAction => {
          const city = cityRegistry.getByTile(to)!;

          return new SneakCaptureCity(
            from,
            to,
            unit,
            city,
            city.player(),
            ruleRegistry
          ) as UnitAction;
        },
      },
      pillage: {
        name: 'pillage',
        criteria: [...pillageCriteria, notInCity, notPillagingPartnersLand],
        effect: (unit: Unit, to: Tile, from: Tile = unit.tile()): UnitAction =>
          new Pillage(
            from,
            to,
            unit,
            ruleRegistry,
            tileImprovementRegistry,
            turn,
            game.pendingEffects
          ),
      },
      sneakPillage: {
        name: 'sneak-pillage',
        criteria: [...pillageCriteria, notInCity, pillagingPartnersLand],
        effect: (unit: Unit, to: Tile, from: Tile = unit.tile()): UnitAction =>
          new SneakPillage(
            from,
            to,
            unit,
            pillagedPartnerOf(unit, to)!,
            ruleRegistry,
            tileImprovementRegistry,
            turn,
            game.pendingEffects
          ) as UnitAction,
      },
      fortify: {
        name: 'fortify',
        criteria: [...fortifyCriteria],
        effect: (unit: Unit, to: Tile, from: Tile = unit.tile()): UnitAction =>
          new Fortify(
            from,
            to,
            unit,
            ruleRegistry,
            turn,
            unitImprovementRegistry,
            game.pendingEffects
          ),
      },
      sleep: {
        name: 'sleep',
        criteria: [
          ...sleepCriteria,
          new Criterion(
            (unit: Unit): boolean =>
              !(isA(unit, LandUnit) && unit.busy() instanceof Stowed)
          ),
        ],
        effect: (unit: Unit, to: Tile, from: Tile = unit.tile()): UnitAction =>
          isLandUnitAtSea(unit, from)
            ? new SleepAboard(from, to, unit, ruleRegistry, turn, unitRegistry)
            : new Sleep(from, to, unit, ruleRegistry, turn, unitRegistry),
      },
      activate: {
        name: 'activate',
        criteria: [...activateCriteria],
        effect: (unit: Unit, to: Tile, from: Tile = unit.tile()): UnitAction =>
          new Activate(from, to, unit, ruleRegistry),
      },
      disband: {
        name: 'disband',
        criteria: [...disbandCriteria],
        effect: (unit: Unit, to: Tile, from: Tile = unit.tile()): UnitAction =>
          new Disband(from, to, unit, ruleRegistry, disbandProduction?.(unit)),
      },
      noOrders: {
        name: 'no-orders',
        criteria: [...noOrdersCriteria],
        effect: (unit: Unit, to: Tile, from: Tile = unit.tile()): UnitAction =>
          new NoOrders(from, to, unit, ruleRegistry),
      },
      foundCity: {
        name: 'found-city',
        criteria: [...foundCityCriteria],
        effect: (unit: Unit, to: Tile, from: Tile = unit.tile()): UnitAction =>
          new FoundCity(
            from,
            to,
            unit,
            cityNameRegistry,
            ruleRegistry,
            workedTileRegistry
          ),
      },
      joinCity: {
        name: 'join-city',
        criteria: [...joinCityCriteria],
        effect: (unit: Unit, to: Tile, from: Tile = unit.tile()): UnitAction =>
          new JoinCity(
            from,
            to,
            unit,
            joinableCity(unit, from, cityRegistry, ruleRegistry)!,
            ruleRegistry,
            cityGrowthRegistry
          ),
      },
      embark: {
        name: 'embark',
        criteria: [
          ...embarkCriteria,
          // Nobody boards a ship in waters they may not enter themselves, unless they are on that land already.
          new Criterion(
            (unit: Unit, to: Tile, from: Tile = unit.tile()): boolean =>
              partnerOf(unit, to) === null ||
              isLetIn(unit, to) ||
              partnerOf(unit, from) === partnerOf(unit, to)
          ),
        ],
        effect: (
          unit: Unit,
          to: Tile,
          from: Tile = unit.tile()
        ): UnitAction => {
          const [transport] = unitRegistry
            .getByTile(to)
            .filter(
              (tileUnit: Unit): boolean => tileUnit instanceof NavalTransport
            )
            .filter(
              (tileUnit: Unit): boolean =>
                (tileUnit as NavalTransport).hasCapacity() &&
                (tileUnit as NavalTransport).canStow(unit)
            );

          return new Embark(
            from,
            to,
            unit,
            transport as unknown as ITransport,
            ruleRegistry
          ) as UnitAction;
        },
      },
      disembark: {
        name: 'disembark',
        criteria: [...landingCriteria, offHeldLand],
        effect: (
          unit: Unit,
          to: Tile,
          from: Tile = unit.tile()
        ): UnitAction => {
          const transport = transportRegistry.getByUnit(unit).transport();

          return new Disembark(
            from,
            to,
            unit,
            transport,
            ruleRegistry
          ) as UnitAction;
        },
      },
      sneakDisembark: {
        name: 'sneak-disembark',
        criteria: [...landingCriteria, ontoHeldLand],
        effect: sneakAshore,
      },
      abortDisembark: {
        name: 'abort-disembark',
        criteria: [...landingCriteria, ontoHeldLand],
        effect: (unit: Unit, to: Tile, from: Tile = unit.tile()): UnitAction =>
          new AbortMove(
            from,
            to,
            unit,
            movePartner(unit, to, from)!,
            ruleRegistry
          ) as UnitAction,
      },
      unload: {
        name: 'unload',
        criteria: [...unloadCriteria],
        effect: (unit: Unit, to: Tile, from: Tile = unit.tile()): UnitAction =>
          new Unload(from, to, unit, ruleRegistry),
      },
      goto: {
        name: 'goto',
        criteria: [
          hasMovesLeft,
          new Criterion(
            (unit: Unit, to: Tile, from: Tile) =>
              to !== from && !to.isNeighbourOf(from)
          ),
          routePlanner.goTo(),
        ],
        effect: routePlanner.goToEffect(GoTo),
      },
      setHomeCity: {
        name: 'set-home-city',
        criteria: [...setHomeCityCriteria],
        effect: (unit: Unit, to: Tile, from: Tile): UnitAction =>
          new SetHomeCity(from, to, unit, ruleRegistry, cityRegistry),
      },
      explore: {
        name: 'explore',
        // Land units that fight, and ships, but no land unit aboard one.
        criteria: [...exploreCriteria, notAtSea],
        effect: (unit: Unit, to: Tile, from: Tile = unit.tile()): UnitAction =>
          new Explore(
            from,
            to,
            unit,
            ruleRegistry,
            strategyRegistry,
            strategyNoteRegistry,
            { pathFinderRegistry, unitRegistry: knownTo(unit) }
          ),
      },
      automate: {
        name: 'automate',
        // Nor at sea, aboard a transport, as `explore`: it has no work to do from there.
        criteria: [...automateCriteria, notAtSea],
        effect: (unit: Unit, to: Tile, from: Tile = unit.tile()): UnitAction =>
          new Automate(
            from,
            to,
            unit,
            ruleRegistry,
            strategyRegistry,
            strategyNoteRegistry,
            { pathFinderRegistry, unitRegistry: knownTo(unit) }
          ),
      },
    },
    partners: { movePartner, pillagedPartnerOf, isLetIn },
    routePlanner,
  };
};

/** `row` only where each of `criteria` holds too. */
export const alsoIf = (row: NamedRow, ...criteria: Criterion[]): NamedRow => ({
  ...row,
  criteria: [...row.criteria, ...criteria],
});

export default unitOrders;
