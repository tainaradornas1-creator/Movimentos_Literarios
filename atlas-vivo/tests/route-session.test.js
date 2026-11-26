import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { startRoute, routeStop, moveRoute, finishRoute } from '../src/route-session.js';
import { createDraftStore } from '../src/drafts.js';

const data = JSON.parse(readFileSync(new URL('../dados/piloto.json', import.meta.url)));
for (const route of data.routes) {
  test(`percurso completo e limites: ${route.title}`, () => {
    let session = startRoute(route);
    assert.equal(moveRoute(session, -1), session);
    assert.equal(finishRoute(session), session);
    for (const eventId of route.ids) {
      assert.equal(routeStop(session), eventId);
      session = moveRoute(session, 1);
    }
    assert.equal(moveRoute(session, 1), session);
    assert.equal(routeStop(moveRoute(session, -1)), route.ids.at(-2));
    session = finishRoute(session);
    assert.equal(session.completed, true);
    assert.equal(moveRoute(session, -1), session);
    assert.equal(routeStop(startRoute(route)), route.ids[0]);
  });
}

test('voltar à parada não altera a hipótese guardada na ficha', () => {
  const notes = createDraftStore();
  const start = startRoute(data.routes[0]);
  const id = routeStop(start);
  notes.set(id, 'Hipótese fictícia');
  const returned = moveRoute(moveRoute(start, 1), -1);
  assert.equal(notes.get(routeStop(returned)), 'Hipótese fictícia');
  assert.equal(start.index, 0);
});
