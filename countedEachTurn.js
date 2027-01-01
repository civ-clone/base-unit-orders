"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.countedEachTurn = void 0;
const StrategyNote_1 = require("@civ-clone/core-strategy/StrategyNote");
/**
 * How often a unit, or a city, has done something this turn, such as attack. Kept in a note under `name` (the rule set's
 *  own, `civ3-unit:attacks`), so that a save has it.
 */
const countedEachTurn = (name) => {
    const keyFor = (by) => (0, StrategyNote_1.generateKey)(name, by), of = (by, { strategyNotes, turn }) => {
        var _a, _b;
        const [when, count] = (_b = (_a = strategyNotes
            .getByKey(keyFor(by))) === null || _a === void 0 ? void 0 : _a.value()) !== null && _b !== void 0 ? _b : [0, 0];
        return when === turn.value() ? count : 0;
    };
    return {
        add: (by, game) => game.strategyNotes.replace(new StrategyNote_1.default(keyFor(by), [game.turn.value(), of(by, game) + 1])),
        forget: (by, { strategyNotes }) => {
            const note = strategyNotes.getByKey(keyFor(by));
            if (note) {
                strategyNotes.unregister(note);
            }
        },
        of,
    };
};
exports.countedEachTurn = countedEachTurn;
exports.default = exports.countedEachTurn;
//# sourceMappingURL=countedEachTurn.js.map