import { journeyFromPath } from '../core/journey';
import type { FieldPoint } from '../core/mood-field';
import { library } from '../state/library.svelte';
import { timers } from '../state/timers.svelte';

const SHORTEST_ROUTE = 4;

/** Drawing a journey by hand on the mood field. */
class RouteDrawing {
  active = $state(false);
  minutes = $state(20);
  points = $state.raw<FieldPoint[]>([]);

  start(minutes: number): void {
    this.minutes = minutes;
    this.points = [];
    this.active = true;
  }

  begin(point: FieldPoint): void {
    this.points = [point];
  }

  extend(point: FieldPoint): void {
    this.points = [...this.points, point];
  }

  finish(): void {
    const { points } = this;
    this.points = [];
    if (points.length < SHORTEST_ROUTE) return; // A tap is not a route. Keep waiting for one.
    this.active = false;
    const name = `Route ${library.journeys.length + 1}`;
    timers.startJourney(library.saveJourney(journeyFromPath(points, this.minutes, name)));
  }

  cancel(): void {
    this.active = false;
    this.points = [];
  }
}

export const drawing = new RouteDrawing();
