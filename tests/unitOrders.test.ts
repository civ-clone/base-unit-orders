import { Fortifiable, NavalTransport } from '@civ-clone/library-unit/Types';
import { Land as LandTerrain, Water } from '@civ-clone/core-terrain/Types';
import {
  NamedRow,
  actionRules,
} from '@civ-clone/base-unit-action-rules/lib/actionRules';
import { OrderName, UnitOrdersOptions, unitOrders } from '../unitOrders';
import { Attack, Defence } from '@civ-clone/core-unit/Yields';
import Action from '@civ-clone/core-unit/Rules/Action';
import City from '@civ-clone/core-city/City';
import Criterion from '@civ-clone/core-rule/Criterion';
import Effect from '@civ-clone/core-rule/Effect';
import { Game } from '@civ-clone/core-game';
import Generator from '@civ-clone/core-world-generator/Generator';
import Player from '@civ-clone/core-player/Player';
import Seen from '@civ-clone/base-unit-seen/Rules/Seen';
import Terrain from '@civ-clone/core-terrain/Terrain';
import Tile from '@civ-clone/core-world/Tile';
import { SneakAttack } from '@civ-clone/library-unit/Actions';
import Unit from '@civ-clone/core-unit/Unit';
import UnitAction from '@civ-clone/core-unit/Action';
import World from '@civ-clone/core-world/World';
import { alsoIf } from '../unitOrders';
import { expect } from 'chai';
import {
  makeCeasefire,
  makePeace,
} from '@civ-clone/base-diplomacy/lib/declareWar';
import { ordersView } from '../ordersView';

class Meadow extends LandTerrain {}
class Sea extends Water {}
class Spearman extends Fortifiable {
  attack(): Attack {
    return new Attack(1);
  }

  defence(): Defence {
    return new Defence(1);
  }
}
class Spy extends Spearman {}
class Ship extends NavalTransport {
  canStow(): boolean {
    return true;
  }

  hasCapacity(): boolean {
    return true;
  }
}

const play = async (rng?: () => number) => {
    class Drawn extends Generator {
      constructor() {
        super(5, 7);
      }

      generate(): Promise<Terrain[]> {
        return Promise.resolve(
          Array(35)
            .fill(0)
            .map((_, index) => (index % 7 === 6 ? new Sea() : new Meadow()))
        );
      }
    }

    const game = new Game({ rng }),
      world = new World(new Drawn(), game.rules, game.landMasses);

    await world.build();

    const [player, rival] = [0, 1].map(() => {
        const player = new Player(game.rules);

        game.players.register(player);

        return player;
      }),
      place = (
        UnitType: typeof Unit,
        by: Player,
        x: number,
        y: number
      ): Unit => {
        const unit = new UnitType(null, by, world.get(x, y), game.rules);

        game.units.register(unit);
        unit.moves().set(1);
        unit.setActive(true);

        return unit;
      };

    return { game, world, player, rival, place };
  },
  partnerOf = (): null => null,
  listed = (
    game: Game,
    names: OrderName[],
    options: Partial<UnitOrdersOptions> = {},
    change: (row: NamedRow) => NamedRow = (row) => row
  ): void => {
    const view = ordersView(game),
      { rows } = unitOrders(
        game,
        { partnerOf, pillageable: () => true, ...options },
        view
      );

    game.rules.register(
      ...actionRules(
        'test',
        names.map((name) => view.asking(change(rows[name] as NamedRow))),
        { ruleRegistry: game.rules }
      )
    );
  },
  offered = (game: Game, unit: Unit, to: Tile): string[] =>
    game.rules
      .get(Action)
      .filter((rule) => rule.validate(unit, to, unit.tile()))
      .map((rule) => rule.id()!.replace('test:unit/action/', ''));

const order = (game: Game, name: string, unit: Unit, to: Tile): UnitAction =>
  game.rules
    .get(Action)
    .find((rule) => rule.id() === `test:unit/action/${name}`)!
    .process(unit, to, unit.tile()) as UnitAction;

describe('unitOrders', (): void => {
  it('should offer what the set lists and nothing else, in its order', async (): Promise<void> => {
    const { game, place, player, world } = await play(),
      unit = place(Spearman, player, 2, 2);

    listed(game, ['noOrders', 'move', 'attack', 'captureCity']);

    expect(offered(game, unit, unit.tile())).to.eql(['no-orders']);
    expect(offered(game, unit, world.get(3, 2))).to.eql(['move']);
    // Too far, and no place for somebody on foot.
    expect(offered(game, unit, world.get(4, 2))).to.eql([]);
    expect(
      offered(game, place(Spearman, player, 5, 2), world.get(6, 2))
    ).to.eql([]);

    unit.moves().set(0);
    expect(offered(game, unit, world.get(3, 2))).to.eql([]);
  });

  it('should attack who is there, and take a city nobody defends', async (): Promise<void> => {
    const { game, place, player, rival, world } = await play(),
      unit = place(Spearman, player, 2, 2),
      defender = place(Spearman, rival, 3, 2);

    listed(game, ['move', 'attack', 'captureCity']);
    expect(offered(game, unit, defender.tile())).to.eql(['attack']);

    game.cities.register(new City(rival, world.get(3, 2), 'City', game.rules));
    expect(offered(game, unit, defender.tile())).to.eql(['attack']);

    game.units.unregister(defender);
    expect(offered(game, unit, world.get(3, 2))).to.eql(['capture-city']);
  });

  it('should leave it to the set who has to be beaten before a city is taken', async (): Promise<void> => {
    const { game, place, player, rival, world } = await play(),
      unit = place(Spearman, player, 2, 2);

    place(Spy, rival, 3, 2);
    game.cities.register(new City(rival, world.get(3, 2), 'City', game.rules));
    listed(game, ['captureCity'], {
      defends: (unit) => !(unit instanceof Spy),
    });
    expect(offered(game, unit, world.get(3, 2))).to.eql(['capture-city']);
  });

  it('should have an order need more where the set says so', async (): Promise<void> => {
    const { game, place, player, world } = await play(),
      unit = place(Spearman, player, 2, 2);

    listed(game, ['move'], {}, (row) =>
      alsoIf(row, new Criterion((unit: Unit, to: Tile) => to.x() > 2))
    );
    expect(offered(game, unit, world.get(3, 2))).to.eql(['move']);
    expect(offered(game, unit, world.get(1, 2))).to.eql([]);
  });

  it('should keep to zones of control, unless the set has none', async (): Promise<void> => {
    const held = async (options: Partial<UnitOrdersOptions>) => {
      const { game, place, player, rival, world } = await play(),
        unit = place(Spearman, player, 2, 1);

      place(Spearman, rival, 3, 2);
      listed(game, ['move'], options);

      return offered(game, unit, world.get(2, 2));
    };

    expect(await held({})).to.eql([]);
    expect(
      await held({ zoneOfControl: new Criterion((): boolean => true) })
    ).to.eql(['move']);
  });

  it('should give nothing away of a unit that hasn’t been found', async (): Promise<void> => {
    const { game, place, player, rival } = await play(),
      unit = place(Spearman, player, 2, 2),
      spy = place(Spy, rival, 3, 2);

    game.rules.register(
      new Seen(
        'test:seen',
        new Criterion((unit: Unit): boolean => unit instanceof Spy),
        new Effect((): boolean => false)
      )
    );
    listed(game, ['move', 'attack']);

    expect(offered(game, unit, spy.tile())).to.eql(['move']);
    // Its own player knows it's there.
    expect(offered(game, spy, unit.tile())).to.eql(['attack']);
  });

  [makePeace, makeCeasefire].forEach((make) =>
    it(`should attack by surprise under ${
      make === makePeace ? 'a peace' : 'a ceasefire'
    }, and know who that breaks it with`, async (): Promise<void> => {
      let rolled = 0;
      const { game, place, player, rival } = await play((): number => {
          rolled++;

          return 0.5;
        }),
        unit = place(Spearman, player, 2, 2),
        defender = place(Spearman, rival, 3, 2);

      make(
        {
          interactionRegistry: game.interactions,
          ruleRegistry: game.rules,
        } as Parameters<typeof make>[0],
        player,
        rival
      );
      listed(game, ['attack', 'sneakAttack']);
      expect(offered(game, unit, defender.tile())).to.eql(['sneak-attack']);

      const action = order(
        game,
        'sneak-attack',
        unit,
        defender.tile()
      ) as SneakAttack;

      expect(action.enemy()).to.equal(rival);
      action.perform();
      expect(rolled).above(0);
    })
  );

  it('should sneak onto land whose holder it has a treaty with, or not go', async (): Promise<void> => {
    const { game, place, player, rival, world } = await play(),
      unit = place(Spearman, player, 2, 2),
      held = (unit: Unit, tile: Tile): Player | null =>
        tile.x() > 2 ? rival : null;

    listed(game, ['move', 'sneakMove', 'abortMove'], { partnerOf: held });
    expect(offered(game, unit, world.get(1, 2))).to.eql(['move']);
    expect(offered(game, unit, world.get(3, 2))).to.eql([
      'sneak-move',
      'abort-move',
    ]);
  });

  it('should board a ship that has room, in waters it may enter', async (): Promise<void> => {
    const boards = async (partner: boolean): Promise<string[]> => {
      const { game, place, player, rival, world } = await play(),
        unit = place(Spearman, player, 5, 2);

      place(Ship, player, 6, 2);
      listed(game, ['embark'], {
        partnerOf: (unit, tile) => (partner && tile.x() === 6 ? rival : null),
      });

      return offered(game, unit, world.get(6, 2));
    };

    expect(await boards(false)).to.eql(['embark']);
    expect(await boards(true)).to.eql([]);
  });
});
