import { Land as LandTerrain, Water } from '@civ-clone/core-terrain/Types';
import { Fortifiable, NavalTransport } from '@civ-clone/library-unit/Types';
import { Move, SneakAttack } from '@civ-clone/library-unit/Actions';
import Effect from '@civ-clone/core-rule/Effect';
import ValidateMove from '@civ-clone/core-unit/Rules/ValidateMove';
import City from '@civ-clone/core-city/City';
import { Game } from '@civ-clone/core-game';
import Generator from '@civ-clone/core-world-generator/Generator';
import Moved from '@civ-clone/core-unit/Rules/Moved';
import Player from '@civ-clone/core-player/Player';
import Sleeping from '@civ-clone/base-unit-action-sleep/Rules/Sleeping';
import Stowed from '@civ-clone/base-unit-action-embark/Busy/Stowed';
import Terrain from '@civ-clone/core-terrain/Terrain';
import Tile from '@civ-clone/core-world/Tile';
import Unit from '@civ-clone/core-unit/Unit';
import World from '@civ-clone/core-world/World';
import { expect } from 'chai';
import { movedRules } from '../movedRules';

class Meadow extends LandTerrain {}
class Sea extends Water {}
class Spearman extends Fortifiable {}

const play = async (options?: Parameters<typeof movedRules>[2]) => {
  class Shore extends Generator {
    constructor() {
      super(3, 5);
    }

    generate(): Promise<Terrain[]> {
      return Promise.resolve(
        Array(15)
          .fill(0)
          .map((_, index) => (index % 5 < 2 ? new Meadow() : new Sea()))
      );
    }
  }

  const game = new Game(),
    world = new World(new Shore(), game.rules, game.landMasses),
    player = new Player(game.rules);

  class Ship extends NavalTransport {
    constructor(city: null, by: Player, tile: Tile) {
      super(city, by, tile, game.rules, game.transports);
    }

    canStow(): boolean {
      return true;
    }

    hasCapacity(): boolean {
      return this.cargo().length < 2;
    }
  }

  await world.build();
  game.players.register(player);
  game.rules.register(
    ...movedRules('test', game, options),
    new ValidateMove(new Effect((): boolean => true))
  );

  const at = (x: number): Tile => world.get(x, 1),
    place = <T extends Unit>(unit: T): T => {
      game.units.register(unit);
      unit.moves().set(1);
      unit.setActive(true);

      return unit;
    },
    sail = (ship: Unit, to: Tile): void => {
      const from = ship.tile();

      ship.setTile(to);
      game.rules.process(Moved, ship, new Move(from, to, ship, game.rules));
    };

  return {
    at,
    game,
    player,
    sail,
    ship: place(new Ship(null, player, at(1))),
    soldier: () => place(new Spearman(null, player, at(1), game.rules)),
  };
};

describe('movedRules', (): void => {
  it('should have a ship leave port with those asleep there, as far as there’s room', async (): Promise<void> => {
    const { at, game, player, sail, ship, soldier } = await play(),
      [awake, ...asleep] = [0, 1, 2, 3].map(soldier);

    game.cities.register(new City(player, at(1), 'Port', game.rules));
    asleep.forEach((unit) => unit.setBusy(new Sleeping()));

    sail(ship, at(2));
    // By where they are in the list, as a unit that isn't the one expected takes for ever to print.
    expect(ship.cargo().map((unit) => asleep.indexOf(unit as never))).to.eql([
      0, 1,
    ]);
    expect(
      ship.cargo().every((unit) => unit.busy() instanceof Stowed)
    ).to.equal(true);
    expect([awake, asleep[2]].map((unit) => unit.tile().x())).to.eql([1, 1]);

    // At sea they all go along.
    sail(ship, at(3));
    expect(ship.cargo().map((unit) => unit.tile().x())).to.eql([3, 3]);
  });

  it('should have who leaves a ship on foot no longer aboard', async (): Promise<void> => {
    const { at, game, sail, ship, soldier } = await play(),
      unit = soldier();

    ship.stow(unit, unit.tile());
    sail(unit, at(0));
    expect(game.transports.hasUnit(unit)).to.equal(false);
  });

  it('should have a unit done for the turn when it has too little left to move', async (): Promise<void> => {
    for (const [spent, left] of [
      [undefined, 0],
      [0.05, 0.1],
    ] as [number | undefined, number][]) {
      const { at, game, sail, soldier } = await play({ spent }),
        unit = soldier();

      unit.moves().set(0.1);
      sail(unit, at(0));
      expect(unit.moves().value()).to.equal(left);
      expect(unit.active()).to.equal(left > 0);
    }
  });

  it('should leave what becomes of a broken treaty to the set', async (): Promise<void> => {
    const broken: number[] = [],
      { at, game, player, soldier } = await play({
        breakPeace: (unit) => {
          broken.push(unit.tile().x());
        },
      }),
      unit = soldier(),
      rival = new Player(game.rules);

    game.rules.process(Moved, unit, new Move(at(1), at(0), unit, game.rules));
    expect(broken).to.eql([]);
    game.rules.process(
      Moved,
      unit,
      new SneakAttack(at(1), at(0), unit, rival, game.rules, game.units)
    );
    expect(broken).to.eql([1]);
  });
});
