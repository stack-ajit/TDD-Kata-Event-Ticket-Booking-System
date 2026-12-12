import type { RequestHandler } from 'express';
import type { EventService } from './event.service.js';

/** HTTP handlers for /api/events. Bodies arrive already validated. */
export function createEventController(events: EventService) {
  const create: RequestHandler = async (req, res) => {
    res.status(201).json(await events.create(req.body));
  };

  return { create };
}
