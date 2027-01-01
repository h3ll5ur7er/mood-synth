import { createRng, pick } from './rng';

const FIRST =
  'Velvet Solar Neon Crystal Midnight Turbo Paper Electric Lunar Golden Silent Hyper Cobalt Plastic Distant Liquid Phantom Coral Magnetic Tiny Amber Borrowed Hollow Chrome Saffron Endless Weightless Polar Secret Burning Gentle Static Marble Feral Cotton Violet Concrete Slow Copper Second'.split(
    ' ',
  );
const SECOND =
  'Comet Highway Arcade Horizon Lagoon Engine Satellite Garden Boulevard Dolphin Castle Signal Runner Avalanche Mirage Cassette Skyline Harbor Voltage Planet Tiger Elevator Telegraph Orchard Parade Lantern Machine Window Tide Motel Antenna Carousel Glacier Thunder Postcard Staircase Ferry Bloom Echo Weather'.split(
    ' ',
  );

/** A track keeps its name whatever you do to it, so the name only depends on the seed. */
export function titleOf(seed: string): string {
  const rng = createRng(`name:${seed}`);
  return `${pick(rng, FIRST)} ${pick(rng, SECOND)}`;
}
