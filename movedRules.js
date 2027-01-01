"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.movedRules = exports.hasEnemy = void 0;
const Types_1 = require("@civ-clone/library-unit/Types");
const Actions_1 = require("@civ-clone/library-unit/Actions");
const sleepAboard_1 = require("./sleepAboard");
const AttackEndsTurn_1 = require("@civ-clone/base-unit-trait-attack-ends-turn/AttackEndsTurn");
const Criterion_1 = require("@civ-clone/core-rule/Criterion");
const Effect_1 = require("@civ-clone/core-rule/Effect");
const High_1 = require("@civ-clone/core-rule/Priorities/High");
const Moved_1 = require("@civ-clone/core-unit/Rules/Moved");
const Sleeping_1 = require("@civ-clone/base-unit-action-sleep/Rules/Sleeping");
const Stowed_1 = require("@civ-clone/base-unit-action-embark/Busy/Stowed");
const stepOf_1 = require("@civ-clone/base-unit-action-rules/lib/stepOf");
/** Whether `action` has an enemy: an attack, a capture or a trespass at peace. */
const hasEnemy = (action) => typeof action.enemy === 'function';
exports.hasEnemy = hasEnemy;
/**
 * What follows from a move in any of the games: it's told of, what's there is seen, a unit out of moves is done for the
 *  turn, a transport takes along who's aboard and picks up who's waiting, who leaves one is off its list, and a treaty an
 *  action breaks is broken. The rules' ids are `<prefix>:unit/moved/<what>`.
 */
const movedRules = (prefix, { cities: cityRegistry, engine, transports: transportRegistry, units: unitRegistry, }, { breakPeace, spent = 0.3 } = {}) => {
    const id = (name) => `${prefix}:unit/moved/${name}`, 
    // Stows each of `units` aboard `transport`, as `Embark` and `LandAircraft` do, until it is full.
    collect = (transport, units) => units.forEach((unit) => {
        if (!transport.hasCapacity() || !transport.canStow(unit)) {
            return;
        }
        transport.stow(unit, unit.tile());
        unit.setBusy(new Stowed_1.default());
    }), 
    // The transport's own units on the tile it has just moved onto, that aren't already aboard something.
    unitsToCollect = (transport, tile = transport.tile()) => unitRegistry
        .getByTile(tile)
        .filter((unit) => unit !== transport &&
        unit.player() === transport.player() &&
        !transportRegistry.hasUnit(unit)), 
    // A transport's own move that took it onto a new tile (not one it was carried along on, and not an attack).
    transportMoved = [
        new Criterion_1.default((unit) => unit instanceof Types_1.NavalTransport),
        new Criterion_1.default((unit, action) => (0, stepOf_1.default)(action) instanceof Actions_1.Move),
        new Criterion_1.default((unit, action) => action.to() === unit.tile()),
    ], isOwnCity = (unit) => { var _a; return ((_a = cityRegistry.getByTile(unit.tile())) === null || _a === void 0 ? void 0 : _a.player()) === unit.player(); };
    return [
        new Moved_1.default(id('emit'), new Effect_1.default((unit, action) => {
            engine.emit('unit:moved', unit, action);
        })),
        new Moved_1.default(id('apply-visibility'), new Effect_1.default((unit) => unit.applyVisibility())),
        new Moved_1.default(id('end-moves-when-exhausted'), new Criterion_1.default((unit) => unit.moves().value() < spent), new Effect_1.default((unit) => {
            unit.moves().set(0);
            unit.setActive(false);
        })),
        new Moved_1.default(
        // A transport leaving one of its player's cities takes only the units sentried aboard (`Stowed`, or `Sleeping`
        // as `moved/collect-sleeping` reads it), and the units sleeping in the city that it has room for, as in the original games:
        // the rest have orders of their own there, or none yet, and stay behind. At sea, all of its cargo goes with it. So does an aircraft aboard a
        // Carrier, awake or not: one aboard has no orders but to take off, which leaves it (`moved/take-off`).
        id('move-cargo'), new Criterion_1.default((unit) => unit instanceof Types_1.NavalTransport), new Criterion_1.default((unit, action) => (0, stepOf_1.default)(action) instanceof Actions_1.Move), new Effect_1.default((unit, action) => {
            var _a;
            const transport = unit, leftPort = ((_a = cityRegistry.getByTile(action.from())) === null || _a === void 0 ? void 0 : _a.player()) === unit.player();
            // Leaving port, the cargo given other orders there, or none yet, goes ashore first, so it doesn't take the room
            //  of the units sleeping there. Then the transport takes on those it can carry, so one put to sleep
            //  after the transport came in (or was built there) sails too: `collect-sleeping`
            //  only picks up those there when it arrives.
            if (leftPort) {
                transport
                    .cargo()
                    .filter((cargo) => !(cargo instanceof Types_1.Air) &&
                    !(cargo.busy() instanceof Stowed_1.default) &&
                    !(cargo.busy() instanceof Sleeping_1.default))
                    .forEach((cargo) => {
                    transport.unload(cargo);
                });
                collect(transport, unitsToCollect(transport, action.from()).filter((tileUnit) => tileUnit.busy() instanceof Sleeping_1.default));
            }
            transport.cargo().forEach((cargo) => {
                cargo.action((0, stepOf_1.default)(action).forUnit(cargo));
                if ((0, sleepAboard_1.isLandUnitAtSea)(cargo) &&
                    transportRegistry.hasUnit(cargo) &&
                    !(cargo.busy() instanceof Stowed_1.default)) {
                    (0, sleepAboard_1.restow)(cargo);
                }
            });
        })),
        // These two come after `move-cargo`, so a unit collected here isn't also sent along the move just made.
        new Moved_1.default(
        // A Carrier that moves onto its player's aircraft picks them up. Aircraft in a city have landed, so they're only
        // collected there if they are sleeping (`moved/collect-sleeping`).
        id('collect-aircraft'), ...transportMoved, new Criterion_1.default((unit) => !isOwnCity(unit)), new Effect_1.default((unit) => collect(unit, unitsToCollect(unit).filter((tileUnit) => tileUnit instanceof Types_1.Air)))),
        new Moved_1.default(
        // A transport that moves into one of its player's cities picks up the units sleeping there.
        id('collect-sleeping'), ...transportMoved, new Criterion_1.default((unit) => isOwnCity(unit)), new Effect_1.default((unit) => collect(unit, unitsToCollect(unit).filter((tileUnit) => tileUnit.busy() instanceof Sleeping_1.default)))),
        new Moved_1.default(id('disembark'), new Criterion_1.default((unit, action) => (0, stepOf_1.default)(action) instanceof Actions_1.Disembark), new Effect_1.default((unit) => {
            const manifest = transportRegistry.getByUnit(unit);
            manifest.transport().unload(unit);
            transportRegistry.unregister(manifest);
            // Woken, as a unit that leaves a transport with a plain `Move` is (`moved/take-off`): asleep ashore, nothing
            //  would ever wake it.
            if (unit.busy() instanceof Stowed_1.default) {
                unit.setBusy();
            }
        })),
        new Moved_1.default(
        // A unit can leave its transport with a plain `Move`, keeping its moves (`Disembark` would end its turn): an
        // aircraft taking off from a Carrier, or a unit walking off a ship in a city. Once it has left the transport's tile
        // it is no longer aboard. A Move that takes it along with the transport (`moved/move-cargo`) leaves it on the
        // transport's tile, so doesn't unload it.
        id('take-off'), new Criterion_1.default((unit, action) => (0, stepOf_1.default)(action) instanceof Actions_1.Move), 
        // A `Disembark` is a `Move` too, and `moved/disembark` unloads it. Every rule's criteria are checked before any
        // effect runs, so without this the unit would still look aboard here.
        new Criterion_1.default((unit, action) => !((0, stepOf_1.default)(action) instanceof Actions_1.Disembark)), new Criterion_1.default((unit) => transportRegistry.hasUnit(unit)), new Criterion_1.default((unit) => transportRegistry.getByUnit(unit).transport().tile() !== unit.tile()), new Effect_1.default((unit) => {
            transportRegistry.getByUnit(unit).transport().unload(unit);
            if (unit.busy() instanceof Stowed_1.default) {
                unit.setBusy();
            }
        })),
        new Moved_1.default(
        // A unit that `AttackEndsTurn` (a `Bomber`, which drops its whole payload in one attack) can't attack again until
        //  next turn.
        id('bomber/end-turn-after-attack'), new High_1.default(), new Criterion_1.default((unit) => unit.hasTrait(AttackEndsTurn_1.default)), new Criterion_1.default((unit, action) => action instanceof Actions_1.Attack || action instanceof Actions_1.SneakAttack), new Effect_1.default((unit) => {
            unit.moves().set(0);
            unit.setActive(false);
        })),
        ...(breakPeace === undefined
            ? []
            : [
                new Moved_1.default(id('break-peace-treaty'), 
                // Any action with an enemy: a sneak attack or capture, or a Diplomat stealing or inciting at peace.
                new Criterion_1.default((unit, action) => (0, exports.hasEnemy)(action)), new Effect_1.default(breakPeace)),
            ]),
    ];
};
exports.movedRules = movedRules;
exports.default = exports.movedRules;
//# sourceMappingURL=movedRules.js.map