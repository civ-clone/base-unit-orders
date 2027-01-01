"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.alsoIf = exports.unitOrders = void 0;
const Actions_1 = require("@civ-clone/library-unit/Actions");
const Types_1 = require("@civ-clone/library-unit/Types");
const sleepAboard_1 = require("./sleepAboard");
const treatyLevel_1 = require("@civ-clone/base-diplomacy/lib/treatyLevel");
const attack_1 = require("@civ-clone/base-unit-action-rules/lib/criteria/attack");
const Action_1 = require("@civ-clone/core-unit/Rules/Action");
const TileOwner_1 = require("@civ-clone/core-territory/TileOwner");
const partners_1 = require("@civ-clone/base-unit-action-rules/lib/criteria/partners");
const City_1 = require("@civ-clone/core-city/City");
const Criterion_1 = require("@civ-clone/core-rule/Criterion");
const Disband_1 = require("@civ-clone/base-unit-action-disband/Disband");
const IgnoresZoneOfControl_1 = require("@civ-clone/base-unit-trait-ignores-zone-of-control/IgnoresZoneOfControl");
const Types_2 = require("@civ-clone/core-terrain/Types");
const LandAircraft_1 = require("@civ-clone/base-unit-action-land-aircraft/LandAircraft");
const MayEnterLand_1 = require("@civ-clone/base-diplomacy/Rules/MayEnterLand");
const NonCombatant_1 = require("@civ-clone/base-unit-trait-non-combatant/NonCombatant");
const Declarations_1 = require("@civ-clone/library-diplomacy/Declarations");
const RoutePlanner_1 = require("@civ-clone/base-unit-action-rules/lib/RoutePlanner");
const Stowed_1 = require("@civ-clone/base-unit-action-embark/Busy/Stowed");
const Unload_1 = require("@civ-clone/base-unit-action-unload/Unload");
const pillage_1 = require("@civ-clone/base-unit-action-rules/lib/criteria/pillage");
const CanEnter_1 = require("@civ-clone/core-unit/Rules/CanEnter");
const move_1 = require("@civ-clone/base-unit-action-rules/lib/criteria/move");
const traits_1 = require("@civ-clone/core-unit/traits");
const joinableCity_1 = require("@civ-clone/base-unit-action-join-city/joinableCity");
const landing_1 = require("@civ-clone/base-unit-action-rules/lib/criteria/landing");
const mayBePillaged_1 = require("@civ-clone/base-unit-action-pillage/lib/mayBePillaged");
const mayEnterLand_1 = require("@civ-clone/base-diplomacy/lib/mayEnterLand");
const orders_1 = require("@civ-clone/base-unit-action-rules/lib/criteria/orders");
const peace_1 = require("@civ-clone/base-unit-action-rules/lib/criteria/peace");
const transport_1 = require("@civ-clone/base-unit-action-rules/lib/criteria/transport");
const zoneOfControl_1 = require("@civ-clone/base-zone-of-control/lib/zoneOfControl");
/**
 * The orders a unit is given in any of the games: to move, attack, take a city, pillage, fortify, sleep, board a ship and
 *  so on, each as a row for `actionRules`. A set lists the ones it has in the order it offers them (a computer player
 *  takes the first it's offered), and changes one with `alsoIf`, or by spreading it into another.
 *
 * `game.units` are all there are. Where some can be hidden, list the rows through `ordersView`'s `asking`.
 */
const unitOrders = (game, { partnerOf, pillageable, pillagedPartnerOf: givenPillagedPartnerOf, defends, pillageCriteria: givenPillageCriteria, isHarmless = () => false, unnoticed = () => false, stepping = (action) => action, disbandProduction, zoneOfControl: givenZoneOfControl, }, { units: unitRegistry, knownTo } = {
    units: game.units,
    knownTo: () => game.units,
}) => {
    const { cityGrowth: cityGrowthRegistry, cityNames: cityNameRegistry, cities: cityRegistry, engine, interactions: interactionRegistry, pathFinders: pathFinderRegistry, rules: ruleRegistry, strategies: strategyRegistry, strategyNotes: strategyNoteRegistry, tileImprovements: tileImprovementRegistry, transports: transportRegistry, turn, unitImprovements: unitImprovementRegistry, workedTiles: workedTileRegistry, } = game;
    // Where an aircraft moving onto `to` would land, for `land-aircraft`.
    const { landsInCity, landingTransport, canLandAircraft } = (0, landing_1.default)({
        cityRegistry,
        unitRegistry,
    });
    // The routes the `goto`, `road-to` and `railroad-to` criteria find, kept for the actions their effects build
    // Every action's criteria are validated before any effect runs, so `goto` comes before
    //  `road-to` and `railroad-to`, which reuse its route.
    const routePlanner = new RoutePlanner_1.default({
        engine,
        pathFinderRegistry,
        ruleRegistry,
        strategyNoteRegistry,
    });
    const { allPeaceExpired, allAtPeace, ownerPeaceExpired, peaceWithOwner } = (0, peace_1.default)({ cityRegistry, interactionRegistry, unitRegistry }), attackCriteria = (0, attack_1.attackCriteria)({ cityRegistry, unitRegistry }), captureCityCriteria = (0, attack_1.captureCityCriteria)({
        cityRegistry,
        ruleRegistry,
        unitRegistry: defends === undefined
            ? unitRegistry
            : {
                getByTile: (tile) => unitRegistry.getByTile(tile).filter(defends),
            },
    });
    const isLetIn = (unit, tile) => {
        const partner = partnerOf(unit, tile);
        return (partner !== null && (0, mayEnterLand_1.default)({ ruleRegistry }, unit, tile, partner));
    }, 
    // `onPartnersLand` is the first of their actions' criteria: it's the cheap one that rules most tiles out (most
    //  tiles aren't worked).
    { movePartner, onPartnersLand, offPartnersLand } = (0, partners_1.default)({
        // Our own units on the tile already let another follow them without asking, but not one that was let in: a
        //  Settlers a rule lets onto a partner's land doesn't bring an army in after it, and nor do Workers, who need
        //  nobody's leave.
        unitRegistry: {
            getByTile: (tile) => unitRegistry
                .getByTile(tile)
                .filter((unit) => !isHarmless(unit) && !isLetIn(unit, tile)),
        },
    }, 
    // One that a rule lets in breaks no treaty by walking there.
    (unit, tile) => isLetIn(unit, tile) ? null : partnerOf(unit, tile)), 
    // Whose land pillaging `tile` damages. A city stops working a tile as another player's unit gets there, so one that
    //  was let in (`MayEnterLand`), its peace unbroken, would pillage it as nobody's: it's still the land of whoever
    //  let it in, where one of their cities could work it and no one else's could.
    ownPillagedPartnerOf = (unit, tile) => {
        const partner = partnerOf(unit, tile);
        if (partner !== null ||
            (0, TileOwner_1.holderOf)(tile) !== null ||
            unit.hasTrait(NonCombatant_1.default) ||
            workedTileRegistry.getByTile(tile) !== null ||
            ruleRegistry.get(MayEnterLand_1.default).length === 0) {
            return partner;
        }
        const owners = new Set(cityRegistry
            // With borders (core-territory), a city's land is what it holds.
            .filter((city) => !city.destroyed() &&
            (0, TileOwner_1.heldBy)(city) === null &&
            city.tiles().includes(tile))
            .map((city) => city.player())), [owner] = owners;
        return owners.size === 1 &&
            owner !== unit.player() &&
            (0, treatyLevel_1.hasTreatyLevel)({ interactionRegistry }, unit.player(), owner, treatyLevel_1.TreatyLevel.Peace) &&
            (0, mayEnterLand_1.default)({ ruleRegistry }, unit, tile, owner)
            ? owner
            : null;
    }, pillagedPartnerOf = givenPillagedPartnerOf !== null && givenPillagedPartnerOf !== void 0 ? givenPillagedPartnerOf : ownPillagedPartnerOf, { pillagingPartnersLand, notPillagingPartnersLand } = (0, partners_1.default)({ unitRegistry }, pillagedPartnerOf);
    const pillageCriteria = givenPillageCriteria !== null && givenPillageCriteria !== void 0 ? givenPillageCriteria : (0, pillage_1.default)({ tileImprovementRegistry }, (0, mayBePillaged_1.default)(ruleRegistry, pillageable)), 
    // Never on a city's tile.
    notInCity = new Criterion_1.default((unit, to) => cityRegistry.getByTile(to) === null), 
    // This is analogous to the original Civilization unit adjacency rules.
    // You may only move your `Unit` to the `Tile` if...
    moveCriteria = (0, move_1.default)({ cityRegistry, ruleRegistry, unitRegistry }, givenZoneOfControl !== null && givenZoneOfControl !== void 0 ? givenZoneOfControl : (0, zoneOfControl_1.default)(unitRegistry, {
        exemptMovers: [
            // ...it's not a `LandUnit` (`Air`, and `Naval` `Unit`s can ignore adjacency `Rule`s)...
            (unit, to, from) => !(0, traits_1.isA)(unit, Types_1.Land),
            // ...it ignores zones of control...
            (unit, to) => unit.hasTrait(IgnoresZoneOfControl_1.default),
        ],
        // ...there's not an enemy `Unit` adjacent to the current `Tile` and also the target `Tile`...
        exerts: (tileUnit, unit) => (0, traits_1.isA)(tileUnit, Types_1.Land) &&
            // Ignore `LandUnit`s in `Transport` on `Water`
            tileUnit.tile().terrain() instanceof Types_2.Land &&
            tileUnit.player() !== unit.player(),
        exemptMoves: [
            // ...unless you're moving to a `Tile` that already has one of your `Unit`s on...
            (unit, to, from) => unitRegistry
                .getByTile(to)
                .filter((tileUnit) => tileUnit.player() === unit.player()).length > 0,
            // ...or to, or from, one of your `City`s.
            (unit, to, from) => [from, to]
                .map((tile) => cityRegistry.getByTile(tile))
                .some((city) => city instanceof City_1.default && city.player() === unit.player()),
        ],
    }));
    const { fortifyCriteria, sleepCriteria, activateCriteria, disbandCriteria, noOrdersCriteria, foundCityCriteria, joinCityCriteria, setHomeCityCriteria, exploreCriteria, automateCriteria, } = (0, orders_1.default)({ cityRegistry, ruleRegistry, unitImprovementRegistry }), { embarkCriteria, disembarkCriteria, unloadCriteria } = (0, transport_1.default)({
        ruleRegistry,
        transportRegistry,
        unitRegistry,
    }), 
    // Not a land unit at sea, aboard a transport.
    notAtSea = new Criterion_1.default((unit, to, from = unit.tile()) => !(0, sleepAboard_1.isLandUnitAtSea)(unit, from));
    const landingCriteria = [
        ...disembarkCriteria,
        new Criterion_1.default((unit, to) => unitRegistry
            .getByTile(to)
            .every((tileUnit) => tileUnit.player() === unit.player())),
        new Criterion_1.default((unit, to) => {
            const city = cityRegistry.getByTile(to);
            return city === null || city.player() === unit.player();
        }),
    ], 
    // Off onto territory a treaty partner holds (core-territory), in a game with borders. Elsewhere a landing is free,
    //  as it was, on a partner's worked and improved land too.
    trespassesOnHeld = (unit, to, from) => (0, TileOwner_1.holderOf)(to) !== null && movePartner(unit, to, from) !== null, offHeldLand = new Criterion_1.default((unit, to, from = unit.tile()) => !trespassesOnHeld(unit, to, from)), 
    // Only from sea: in port a unit aboard can walk ashore, which `sneak-move` and `abort-move` ask about already.
    ontoHeldLand = new Criterion_1.default((unit, to, from = unit.tile()) => !from.isLand() && trespassesOnHeld(unit, to, from)), sneakAshore = (unit, to, from = unit.tile()) => new Actions_1.SneakMove(from, to, unit, movePartner(unit, to, from), ruleRegistry, transportRegistry.getByUnit(unit).transport());
    return {
        criteria: {
            attack: attackCriteria,
            captureCity: captureCityCriteria,
            move: moveCriteria,
            pillage: pillageCriteria,
            landing: landingCriteria,
            notInCity,
            notAtSea,
        },
        rows: {
            landAircraft: {
                name: 'land-aircraft',
                criteria: [
                    Action_1.isNeighbouringTile,
                    Action_1.hasMovesLeft,
                    new Criterion_1.default((unit, to) => canLandAircraft(unit, to)),
                    new Criterion_1.default((unit, to) => unitRegistry
                        .getByTile(to)
                        .every((tileUnit) => tileUnit.player() === unit.player())),
                    // An add-on's `CanEnter` rules can keep it off the square, as they do a move.
                    (0, CanEnter_1.canEnterCriterion)(ruleRegistry),
                ],
                effect: (unit, to, from = unit.tile()) => new LandAircraft_1.default(from, to, unit, 
                // A city with a Carrier in it: land in the city.
                landsInCity(unit, to) ? null : landingTransport(unit, to), ruleRegistry),
            },
            move: {
                name: 'move',
                criteria: [...moveCriteria, offPartnersLand],
                effect: (unit, to, from = unit.tile()) => stepping(new Actions_1.Move(from, to, unit, ruleRegistry)),
            },
            sneakMove: {
                name: 'sneak-move',
                criteria: [onPartnersLand, ...moveCriteria],
                effect: (unit, to, from = unit.tile()) => stepping(new Actions_1.SneakMove(from, to, unit, movePartner(unit, to, from), ruleRegistry)),
            },
            abortMove: {
                name: 'abort-move',
                criteria: [onPartnersLand, ...moveCriteria],
                effect: (unit, to, from = unit.tile()) => new Actions_1.AbortMove(from, to, unit, movePartner(unit, to, from), ruleRegistry),
            },
            attack: {
                name: 'attack',
                criteria: [
                    ...attackCriteria,
                    new Criterion_1.default((unit, to, from = unit.tile()) => unnoticed(unit, to) || allPeaceExpired.validate(unit, to, from)),
                ],
                effect: (unit, to, from = unit.tile()) => new Actions_1.Attack(from, to, unit, ruleRegistry, knownTo(unit), game.rng),
            },
            sneakAttack: {
                name: 'sneak-attack',
                criteria: [
                    ...attackCriteria,
                    allAtPeace,
                    new Criterion_1.default((unit, to) => !unnoticed(unit, to)),
                ],
                effect: (unit, to, from = unit.tile()) => {
                    const enemies = Array.from(new Set(unitRegistry
                        .getByTile(to)
                        .filter((tileUnit) => interactionRegistry
                        .getByPlayers(unit.player(), tileUnit.player())
                        .some((interaction) => interaction instanceof Declarations_1.Peace && interaction.active()))
                        .map((unit) => unit.player())));
                    if (enemies.length > 1) {
                        console.warn('Multiple targets for declaring war:');
                        console.warn(enemies);
                        console.warn('core-unit/Rules/Unit/action.ts');
                    }
                    return new Actions_1.SneakAttack(from, to, unit, enemies[0], ruleRegistry, knownTo(unit));
                },
            },
            captureCity: {
                name: 'capture-city',
                criteria: [...captureCityCriteria, ownerPeaceExpired],
                effect: (unit, to, from = unit.tile()) => {
                    const city = cityRegistry.getByTile(to);
                    return new Actions_1.CaptureCity(from, to, unit, city, ruleRegistry);
                },
            },
            sneakCaptureCity: {
                name: 'sneak-capture-city',
                criteria: [...captureCityCriteria, peaceWithOwner],
                effect: (unit, to, from = unit.tile()) => {
                    const city = cityRegistry.getByTile(to);
                    return new Actions_1.SneakCaptureCity(from, to, unit, city, city.player(), ruleRegistry);
                },
            },
            pillage: {
                name: 'pillage',
                criteria: [...pillageCriteria, notInCity, notPillagingPartnersLand],
                effect: (unit, to, from = unit.tile()) => new Actions_1.Pillage(from, to, unit, ruleRegistry, tileImprovementRegistry, turn, game.pendingEffects),
            },
            sneakPillage: {
                name: 'sneak-pillage',
                criteria: [...pillageCriteria, notInCity, pillagingPartnersLand],
                effect: (unit, to, from = unit.tile()) => new Actions_1.SneakPillage(from, to, unit, pillagedPartnerOf(unit, to), ruleRegistry, tileImprovementRegistry, turn, game.pendingEffects),
            },
            fortify: {
                name: 'fortify',
                criteria: [...fortifyCriteria],
                effect: (unit, to, from = unit.tile()) => new Actions_1.Fortify(from, to, unit, ruleRegistry, turn, unitImprovementRegistry, game.pendingEffects),
            },
            sleep: {
                name: 'sleep',
                criteria: [
                    ...sleepCriteria,
                    new Criterion_1.default((unit) => !((0, traits_1.isA)(unit, Types_1.Land) && unit.busy() instanceof Stowed_1.default)),
                ],
                effect: (unit, to, from = unit.tile()) => (0, sleepAboard_1.isLandUnitAtSea)(unit, from)
                    ? new sleepAboard_1.Sleep(from, to, unit, ruleRegistry, turn, unitRegistry)
                    : new Actions_1.Sleep(from, to, unit, ruleRegistry, turn, unitRegistry),
            },
            activate: {
                name: 'activate',
                criteria: [...activateCriteria],
                effect: (unit, to, from = unit.tile()) => new Actions_1.Activate(from, to, unit, ruleRegistry),
            },
            disband: {
                name: 'disband',
                criteria: [...disbandCriteria],
                effect: (unit, to, from = unit.tile()) => new Disband_1.default(from, to, unit, ruleRegistry, disbandProduction === null || disbandProduction === void 0 ? void 0 : disbandProduction(unit)),
            },
            noOrders: {
                name: 'no-orders',
                criteria: [...noOrdersCriteria],
                effect: (unit, to, from = unit.tile()) => new Actions_1.NoOrders(from, to, unit, ruleRegistry),
            },
            foundCity: {
                name: 'found-city',
                criteria: [...foundCityCriteria],
                effect: (unit, to, from = unit.tile()) => new Actions_1.FoundCity(from, to, unit, cityNameRegistry, ruleRegistry, workedTileRegistry),
            },
            joinCity: {
                name: 'join-city',
                criteria: [...joinCityCriteria],
                effect: (unit, to, from = unit.tile()) => new Actions_1.JoinCity(from, to, unit, (0, joinableCity_1.joinableCity)(unit, from, cityRegistry, ruleRegistry), ruleRegistry, cityGrowthRegistry),
            },
            embark: {
                name: 'embark',
                criteria: [
                    ...embarkCriteria,
                    // Nobody boards a ship in waters they may not enter themselves, unless they are on that land already.
                    new Criterion_1.default((unit, to, from = unit.tile()) => partnerOf(unit, to) === null ||
                        isLetIn(unit, to) ||
                        partnerOf(unit, from) === partnerOf(unit, to)),
                ],
                effect: (unit, to, from = unit.tile()) => {
                    const [transport] = unitRegistry
                        .getByTile(to)
                        .filter((tileUnit) => tileUnit instanceof Types_1.NavalTransport)
                        .filter((tileUnit) => tileUnit.hasCapacity() &&
                        tileUnit.canStow(unit));
                    return new Actions_1.Embark(from, to, unit, transport, ruleRegistry);
                },
            },
            disembark: {
                name: 'disembark',
                criteria: [...landingCriteria, offHeldLand],
                effect: (unit, to, from = unit.tile()) => {
                    const transport = transportRegistry.getByUnit(unit).transport();
                    return new Actions_1.Disembark(from, to, unit, transport, ruleRegistry);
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
                effect: (unit, to, from = unit.tile()) => new Actions_1.AbortMove(from, to, unit, movePartner(unit, to, from), ruleRegistry),
            },
            unload: {
                name: 'unload',
                criteria: [...unloadCriteria],
                effect: (unit, to, from = unit.tile()) => new Unload_1.default(from, to, unit, ruleRegistry),
            },
            goto: {
                name: 'goto',
                criteria: [
                    Action_1.hasMovesLeft,
                    new Criterion_1.default((unit, to, from) => to !== from && !to.isNeighbourOf(from)),
                    routePlanner.goTo(),
                ],
                effect: routePlanner.goToEffect(Actions_1.GoTo),
            },
            setHomeCity: {
                name: 'set-home-city',
                criteria: [...setHomeCityCriteria],
                effect: (unit, to, from) => new Actions_1.SetHomeCity(from, to, unit, ruleRegistry, cityRegistry),
            },
            explore: {
                name: 'explore',
                // Land units that fight, and ships, but no land unit aboard one.
                criteria: [...exploreCriteria, notAtSea],
                effect: (unit, to, from = unit.tile()) => new Actions_1.Explore(from, to, unit, ruleRegistry, strategyRegistry, strategyNoteRegistry, { pathFinderRegistry, unitRegistry: knownTo(unit) }),
            },
            automate: {
                name: 'automate',
                // Nor at sea, aboard a transport, as `explore`: it has no work to do from there.
                criteria: [...automateCriteria, notAtSea],
                effect: (unit, to, from = unit.tile()) => new Actions_1.Automate(from, to, unit, ruleRegistry, strategyRegistry, strategyNoteRegistry, { pathFinderRegistry, unitRegistry: knownTo(unit) }),
            },
        },
        partners: { movePartner, pillagedPartnerOf, isLetIn },
        routePlanner,
    };
};
exports.unitOrders = unitOrders;
/** `row` only where each of `criteria` holds too. */
const alsoIf = (row, ...criteria) => ({
    ...row,
    criteria: [...row.criteria, ...criteria],
});
exports.alsoIf = alsoIf;
exports.default = exports.unitOrders;
//# sourceMappingURL=unitOrders.js.map