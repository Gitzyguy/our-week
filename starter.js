'use strict';
// What a new device starts with. Everything here can be changed in the app. No real names, places or times.
const COLORS = ['orange', 'green', 'blue', 'purple', 'pink', 'yellow', 'teal', 'red', 'brown', 'grey'];
const STARTER = (() => {
  const people = [
    { id: 'a', name: 'Child A', role: 'child', mark: 'A', wake: '07:00', out: '20:30', extra: 30 }, { id: 'b', name: 'Child B', role: 'child', mark: 'B', wake: '07:00', out: '20:00', extra: 30 },
    { id: 'p1', name: 'Adult 1', role: 'adult', mark: '1' }, { id: 'p2', name: 'Adult 2', role: 'adult', mark: '2' }];
  const groups = [
    ['sports', 'Sports', 'orange'], ['learning', 'Learning', 'green'], ['home', 'Home', 'grey'], ['family', 'Family', 'blue'], ['free', 'Free', 'yellow'], ['other', 'Other', 'purple']];
  // id, group, name, icon, minutes, marks: B large on the printed week, M moving, G game, S screen, D all day, X no school
  const list = [
    ['soccer-practice', 'sports', 'Soccer practice', '⚽', 60, 'BM'], ['soccer-game', 'sports', 'Soccer game', '⚽', 60, 'BMG'], ['basketball-practice', 'sports', 'Basketball practice', '🏀', 60, 'BM'], ['basketball-game', 'sports', 'Basketball game', '🏀', 60, 'BMG'], ['tumbling', 'sports', 'Tumbling', '🤸', 60, 'BM'], ['other-sport', 'sports', 'Other sport', '🏅', 60, 'BM'],
    ['homework', 'learning', 'Homework', '✏️', 30, ''], ['reading', 'learning', 'Reading', '📖', 20, ''], ['shona-app', 'learning', 'Shona app', '🗣️', 10, 'S'], ['shona-speaking', 'learning', 'Shona speaking', '💬', 15, ''], ['school', 'learning', 'School', '🏫', 420, ''],
    ['chores', 'home', 'Chores', '🧹', 20, ''], ['meals', 'home', 'Meal', '🍽️', 30, ''], ['bath', 'home', 'Bath', '🛁', 20, ''], ['pack', 'home', 'Pack bags', '🎒', 10, ''], ['bedtime', 'home', 'Bedtime', '🌙', 20, ''],
    ['one-on-one', 'family', 'One-on-one time', '💛', 15, ''], ['game-night', 'family', 'Game night', '🎲', 60, 'B'], ['outing', 'family', 'Outing', '🚗', 120, 'B'], ['call-family', 'family', 'Call family', '📞', 20, ''],
    ['outside', 'free', 'Outside play', '🌳', 60, 'M'], ['free-play', 'free', 'Free play', '🧩', 60, ''], ['screen', 'free', 'Screen window', '📺', 90, 'S'],
    ['appointment', 'other', 'Appointment', '🩺', 60, 'B'], ['party', 'other', 'Birthday party', '🎂', 120, 'B'], ['school-event', 'other', 'School event', '🎭', 60, 'B'], ['no-school', 'other', 'No school', '🏠', 0, 'BDX'], ['note', 'other', 'Note', '📌', 0, 'BD']];
  // A small sample. A setup file can bring the family's own.
  const both = ['a', 'b'], wk = [1, 2, 3, 4, 5];
  const templates = [
    { id: 'school-week', name: 'School week', items: [
      { tile: 'school', who: both, days: wk, start: '08:00', end: '15:00', school: true }, { tile: 'homework', who: both, days: wk, start: '16:00', end: '16:30', school: true },
      { tile: 'meals', title: 'Dinner', who: ['family'], days: wk, start: '18:00', end: '18:30' }, { tile: 'reading', who: both, days: wk, start: '19:40', end: '20:00' }] },
    { id: 'weekend', name: 'Weekend', items: [
      { tile: 'chores', who: both, days: [6], start: '09:00', end: '09:20' }, { tile: 'outside', who: ['family'], days: [0, 6], start: '10:00', end: '11:00' }, { tile: 'screen', who: both, days: [0, 6], start: '14:30', end: '16:00' }] },
    { id: 'break-day', name: 'Break day', oneDay: true, items: [
      { tile: 'reading', who: both, days: [0, 1, 2, 3, 4, 5, 6], start: '09:00', end: '09:20' }, { tile: 'outside', who: both, days: [0, 1, 2, 3, 4, 5, 6], start: '10:00', end: '11:00' }, { tile: 'free-play', who: both, days: [0, 1, 2, 3, 4, 5, 6], start: '13:00', end: '14:30' }, { tile: 'screen', who: both, days: [0, 1, 2, 3, 4, 5, 6], start: '14:30', end: '16:00' }] }];
  return {
    people, categories: groups.map(([id, name, color], order) => ({ id, name, color, order, hidden: false })),
    tiles: list.map(([id, cat, name, icon, len, m], order) => ({ id, cat, name, icon, color: null, order, hidden: false, big: m.includes('B'), active: m.includes('M'), kind: m.includes('G') ? 'game' : cat === 'sports' ? 'sport' : m.includes('S') ? 'screen' : m.includes('X') ? 'closed' : cat === 'free' ? 'free' : 'plain', allDay: m.includes('D'), last: len ? { len } : {} })),
    templates,
  };
})();
