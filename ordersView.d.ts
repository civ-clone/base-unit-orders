import { ActionRow } from '@civ-clone/base-unit-action-rules/lib/actionRules';
import { Game } from '@civ-clone/core-game';
import Unit from '@civ-clone/core-unit/Unit';
import { UnitRegistry } from '@civ-clone/core-unit/UnitRegistry';
/** The units whoever gives an order goes by. */
export interface OrdersView {
    units: UnitRegistry;
    knownTo: (unit: Unit) => UnitRegistry;
}
/**
 * The units as they are to whoever is given orders: an order offered for a unit its player hasn't found (a submarine) would
 *  show that it was there, and whose it is.
 *
 * `units` is for the orders' criteria and effects, which ask for a tile's units without saying for whom, so it takes them to be
 *  asking for the unit whose orders `asking` is working out, and for nobody at any other time, when it has every unit.
 */
export declare const ordersView: ({ rules, units, }: Pick<Game, 'rules' | 'units'>) => OrdersView & {
    asking: (row: ActionRow) => ActionRow;
};
export default ordersView;
