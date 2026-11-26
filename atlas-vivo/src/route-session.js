export function startRoute(route) {
  return { route, index: 0, completed: false };
}

export function routeStop({ route, index }) {
  return route.ids[index];
}

export function moveRoute(session, direction) {
  const index = session.index + direction;
  if (session.completed || ![-1, 1].includes(direction) ||
      index < 0 || index >= session.route.ids.length) return session;
  return { ...session, index };
}

export function finishRoute(session) {
  if (session.index !== session.route.ids.length - 1 || session.completed) return session;
  return { ...session, completed: true };
}
