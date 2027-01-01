'use strict';
// What a new device starts with. Everything here can be changed in the app. No real names, places or times.
const COLORS = ['orange', 'green', 'blue', 'purple', 'pink', 'yellow', 'teal', 'red', 'brown', 'grey'];
const STARTER = (() => {
  const people = [
    { id: 'a', name: 'Child A', role: 'child', mark: 'A', wake: '07:00', out: '20:30', extra: 30 }, { id: 'b', name: 'Child B', role: 'child', mark: 'B', wake: '07:00', out: '20:00', extra: 30 },
    { id: 'p1', name: 'Adult 1', role: 'adult', mark: '1' }, { id: 'p2', name: 'Adult 2', role: 'adult', mark: '2' }];
  const groups = [
    ['sports', 'Sports', 'orange'], ['learning', 'Learning', 'green'], ['home', 'Home', 'grey'], ['family', 'Family', 'blue'], ['free', 'Free', 'yellow'], ['other', 'Other', 'purple']];
  // id, group, name, icon, minutes, marks: B large on the printed week, M moving, G game, S screen, D all day, X no school, V movie
  const list = [
    ['soccer-practice', 'sports', 'Soccer practice', '⚽', 60, 'BM'], ['soccer-game', 'sports', 'Soccer game', '⚽', 60, 'BMG'], ['basketball-practice', 'sports', 'Basketball practice', '🏀', 60, 'BM'], ['basketball-game', 'sports', 'Basketball game', '🏀', 60, 'BMG'], ['tumbling', 'sports', 'Tumbling', '🤸', 60, 'BM'], ['other-sport', 'sports', 'Other sport', '🏅', 60, 'BM'],
    ['homework', 'learning', 'Homework', '✏️', 30, ''], ['reading', 'learning', 'Reading', '📖', 20, ''], ['shona-app', 'learning', 'Shona app', '🗣️', 10, 'S'], ['shona-speaking', 'learning', 'Shona speaking', '💬', 15, ''], ['school', 'learning', 'School', '🏫', 420, ''],
    ['chores', 'home', 'Chores', '🧹', 20, ''], ['meals', 'home', 'Meal', '🍽️', 30, ''], ['bath', 'home', 'Bath', '🛁', 20, ''], ['pack', 'home', 'Pack bags', '🎒', 10, ''], ['bedtime', 'home', 'Bedtime', '🌙', 20, ''],
    ['one-on-one', 'family', 'One-on-one time', '💛', 15, ''], ['game-night', 'family', 'Game night', '🎲', 60, 'B'], ['movies', 'family', 'Movies', '🎬', 150, 'BV'], ['outing', 'family', 'Outing', '🚗', 120, 'B'], ['call-family', 'family', 'Call family', '📞', 20, ''],
    ['outside', 'free', 'Outside play', '🌳', 60, 'M'], ['free-play', 'free', 'Free play', '🧩', 60, ''], ['screen', 'free', 'Screen window', '📺', 90, 'S'], ['show', 'free', 'Show', '🍿', 30, 'S'], ['video-games', 'free', 'Video games', '🎮', 30, 'S'], ['tablet', 'free', 'Tablet', '📱', 30, 'S'],
    ['appointment', 'other', 'Appointment', '🩺', 60, 'B'], ['party', 'other', 'Birthday party', '🎂', 120, 'B'], ['school-event', 'other', 'School event', '🎭', 60, 'B'], ['no-school', 'other', 'No school', '🏠', 0, 'BDX'], ['note', 'other', 'Note', '📌', 0, 'BD']];
  // The daily routine. The planner in plan.js picks the times. days: 0 is Sunday. brk: also on weekdays with no school.
  // id, tile, name, minutes, shortest useful minutes, days, on breaks, who: each child, together, or solo (one child with one adult)
  const wk = [1, 2, 3, 4, 5], every = [0, 1, 2, 3, 4, 5, 6];
  const needs = [
    ['snack', 'meals', 'Snack, rest', 20, 10, wk, false, 'each'], ['homework', 'homework', 'Homework', 30, 20, [1, 2, 3, 4], false, 'each'], ['move', 'outside', 'Outside play', 60, 30, every, true, 'each'],
    ['app', 'shona-app', 'Shona app', 10, 10, [1, 2, 3, 4, 6], true, 'each'], ['speak', 'shona-speaking', 'Shona, no screen', 20, 10, [0, 5], false, 'together'],
    ['chores', 'chores', 'Chores', 20, 10, [6], true, 'each'], ['lunch', 'meals', 'Lunch', 30, 20, [0, 6], true, 'together'], ['screen', 'screen', 'Screen window', 90, 30, [0, 6], true, 'each'],
    ['dinner', 'meals', 'Dinner', 30, 20, every, true, 'together'], ['one', 'one-on-one', 'One-on-one time', 15, 10, every, true, 'solo'], ['game', 'game-night', 'Family game night', 60, 30, [5], false, 'together'],
    ['pack', 'pack', 'Pack bags, lay out clothes', 10, 10, [0], false, 'each'], ['bath', 'bath', 'Bath', 20, 10, every, true, 'each'], ['read', 'reading', 'Reading', 20, 10, every, true, 'each']]
    .map(([id, tile, title, min, short, days, brk, per]) => ({ id, tile, title, min, short, days, brk, per, on: true, at: null }));
  return {
    people, categories: groups.map(([id, name, color], order) => ({ id, name, color, order, hidden: false })),
    tiles: list.map(([id, cat, name, icon, len, m], order) => ({ id, cat, name, icon, color: null, order, hidden: false, big: m.includes('B'), active: m.includes('M'), kind: m.includes('G') ? 'game' : cat === 'sports' ? 'sport' : m.includes('S') ? 'screen' : m.includes('V') ? 'movie' : m.includes('X') ? 'closed' : cat === 'free' ? 'free' : 'plain', allDay: m.includes('D'), last: m.includes('V') ? { len, start: '14:00', drive: 15, early: 10 } : len ? { len } : {} })),
    needs, school: { start: '08:00', end: '15:00', home: '15:20', last: null },
  };
})();
