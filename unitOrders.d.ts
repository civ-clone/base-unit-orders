import { NamedRow } from '@civ-clone/base-unit-action-rules/lib/actionRules';
import { OrdersView } from './ordersView';
import { PartnerOf } from '@civ-clone/base-unit-action-rules/lib/criteria/partners';
import Criterion from '@civ-clone/core-rule/Criterion';
import { Game } from '@civ-clone/core-game';
import Player from '@civ-clone/core-player/Player';
import RoutePlanner from '@civ-clone/base-unit-action-rules/lib/RoutePlanner';
import Tile from '@civ-clone/core-world/Tile';
import TileImprovement from '@civ-clone/core-tile-improvement/TileImprovement';
import Unit from '@civ-clone/core-unit/Unit';
import UnitAction from '@civ-clone/core-unit/Action';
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
export declare const unitOrders: (game: Game, { partnerOf, pillageable, pillagedPartnerOf: givenPillagedPartnerOf, defends, pillageCriteria: givenPillageCriteria, isHarmless, unnoticed, stepping, disbandProduction, zoneOfControl: givenZoneOfControl, }: UnitOrdersOptions, { units: unitRegistry, knownTo }?: OrdersView) => {
    criteria: OrderCriteria;
    rows: {
        landAircraft: {
            name: string;
            criteria: Criterion<[unit: Unit, to: Tile]>[];
            effect: (unit: Unit, to: Tile, from?: Tile) => UnitAction;
        };
        move: {
            name: string;
            criteria: Criterion<any[]>[];
            effect: (unit: Unit, to: Tile, from?: Tile) => UnitAction;
        };
        sneakMove: {
            name: string;
            criteria: Criterion<any[]>[];
            effect: (unit: Unit, to: Tile, from?: Tile) => UnitAction;
        };
        abortMove: {
            name: string;
            criteria: Criterion<any[]>[];
            effect: (unit: Unit, to: Tile, from?: Tile) => UnitAction;
        };
        attack: {
            name: string;
            criteria: Criterion<[unit: Unit, to: Tile, from?: Tile | undefined]>[];
            effect: (unit: Unit, to: Tile, from?: Tile) => UnitAction;
        };
        sneakAttack: {
            name: string;
            criteria: Criterion<[unit: Unit, to: Tile]>[];
            effect: (unit: Unit, to: Tile, from?: Tile) => UnitAction;
        };
        captureCity: {
            name: string;
            criteria: Criterion<any[]>[];
            effect: (unit: Unit, to: Tile, from?: Tile) => UnitAction;
        };
        sneakCaptureCity: {
            name: string;
            criteria: Criterion<any[]>[];
            effect: (unit: Unit, to: Tile, from?: Tile) => UnitAction;
        };
        pillage: {
            name: string;
            criteria: Criterion<[unit: Unit, to: Tile]>[];
            effect: (unit: Unit, to: Tile, from?: Tile) => UnitAction;
        };
        sneakPillage: {
            name: string;
            criteria: Criterion<[unit: Unit, to: Tile]>[];
            effect: (unit: Unit, to: Tile, from?: Tile) => UnitAction;
        };
        fortify: {
            name: string;
            criteria: Criterion<any[]>[];
            effect: (unit: Unit, to: Tile, from?: Tile) => UnitAction;
        };
        sleep: {
            name: string;
            criteria: Criterion<[unit: Unit]>[];
            effect: (unit: Unit, to: Tile, from?: Tile) => UnitAction;
        };
        activate: {
            name: string;
            criteria: Criterion<any[]>[];
            effect: (unit: Unit, to: Tile, from?: Tile) => UnitAction;
        };
        disband: {
            name: string;
            criteria: Criterion<any[]>[];
            effect: (unit: Unit, to: Tile, from?: Tile) => UnitAction;
        };
        noOrders: {
            name: string;
            criteria: Criterion<any[]>[];
            effect: (unit: Unit, to: Tile, from?: Tile) => UnitAction;
        };
        foundCity: {
            name: string;
            criteria: Criterion<any[]>[];
            effect: (unit: Unit, to: Tile, from?: Tile) => UnitAction;
        };
        joinCity: {
            name: string;
            criteria: Criterion<any[]>[];
            effect: (unit: Unit, to: Tile, from?: Tile) => UnitAction;
        };
        embark: {
            name: string;
            criteria: Criterion<[unit: Unit, to: Tile, from?: Tile | undefined]>[];
            effect: (unit: Unit, to: Tile, from?: Tile) => UnitAction;
        };
        disembark: {
            name: string;
            criteria: Criterion<[unit: Unit, to: Tile]>[];
            effect: (unit: Unit, to: Tile, from?: Tile) => UnitAction;
        };
        sneakDisembark: {
            name: string;
            criteria: Criterion<[unit: Unit, to: Tile]>[];
            effect: (unit: Unit, to: Tile, from?: Tile) => UnitAction;
        };
        abortDisembark: {
            name: string;
            criteria: Criterion<[unit: Unit, to: Tile]>[];
            effect: (unit: Unit, to: Tile, from?: Tile) => UnitAction;
        };
        unload: {
            name: string;
            criteria: Criterion<any[]>[];
            effect: (unit: Unit, to: Tile, from?: Tile) => UnitAction;
        };
        goto: {
            name: string;
            criteria: Criterion<[unit: Unit, to: Tile, from: Tile]>[];
            effect: import("@civ-clone/core-rule/Effect").Effect<any[], any>;
        };
        setHomeCity: {
            name: string;
            criteria: Criterion<any[]>[];
            effect: (unit: Unit, to: Tile, from: Tile) => UnitAction;
        };
        explore: {
            name: string;
            criteria: Criterion<[unit: Unit, to: Tile, from?: Tile | undefined]>[];
            effect: (unit: Unit, to: Tile, from?: Tile) => UnitAction;
        };
        automate: {
            name: string;
            criteria: Criterion<[unit: Unit, to: Tile, from?: Tile | undefined]>[];
            effect: (unit: Unit, to: Tile, from?: Tile) => UnitAction;
        };
    };
    partners: {
        movePartner: (unit: Unit, to: Tile, from?: Tile | undefined) => Player | null;
        pillagedPartnerOf: PartnerOf;
        isLetIn: (unit: Unit, tile: Tile) => boolean;
    };
    routePlanner: RoutePlanner;
};
/** `row` only where each of `criteria` holds too. */
export declare const alsoIf: (row: NamedRow, ...criteria: Criterion[]) => NamedRow;
export default unitOrders;
