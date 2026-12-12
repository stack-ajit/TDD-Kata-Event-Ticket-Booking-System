import type { RequestHandler } from 'express';
import type { EventService } from './event.service.js';

/** HTTP handlers for /api/events. Bodies arrive already validated. */
export function createEventController(events: EventService) {
  const create: RequestHandler = async (req, res) => {
    res.status(201).json(await events.create(req.body));
  };

  const update: RequestHandler = async (req, res) => {
    res.status(200).json(await events.update(req.params.id as string, req.body));
  };

  const remove: RequestHandler = async (req, res) => {
    await events.delete(req.params.id as string);
    res.status(204).end();
  };

  const list: RequestHandler = async (_req, res) => {
    res.status(200).json({ data: await events.listUpcoming() });
  };

  const search: RequestHandler = async (_req, res) => {
    res.status(200).json({ data: await events.listUpcoming(res.locals.query) });
  };

  const addSeats: RequestHandler = async (req, res) => {
    res.status(200).json(await events.addSeats(req.params.id as string, req.body.seats));
  };

  return { create, update, remove, list, search, addSeats };
}
