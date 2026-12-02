-- Guess The ...'s cosmetic shop, shared by every mode (Chart, Flag, Size, Price): scene themes, guess effects,
-- reveal effects, result celebrations and art styles (visual only; rarity follows price). Prompts, answers,
-- scoring and records are unchanged.

begin;

alter table public.cosmetic_items drop constraint cosmetic_items_game_check;
alter table public.cosmetic_items
  add constraint cosmetic_items_game_check check (game in ('snake', '2048', 'flutter', 'sudoku', 'fruit-slice', 'stacker', 'gem-chase', 'space-blaster', 'zip', 'patches', 'tango', 'queens', 'paper-trails', 'front-wars', 'blank-atlas', 'the-ascent', 'sumbreak', 'who-am-i', 'guess-the'));

insert into public.cosmetic_items (id, kind, game, category, price)
select v.id, 'game', 'guess-the', v.category, v.price
from (values
  ('guess-the-detectives-desk', 'scene', 90),
  ('guess-the-retro-diner', 'scene', 100),
  ('guess-the-tv-studio', 'scene', 110),
  ('guess-the-carnival-midway', 'scene', 120),
  ('guess-the-mission-control', 'scene', 130),
  ('guess-the-greenhouse', 'scene', 140),
  ('guess-the-map-room', 'scene', 150),
  ('guess-the-neon-alley', 'scene', 160),
  ('guess-the-observatory', 'scene', 180),
  ('guess-the-snow-globe', 'scene', 200),
  ('guess-the-rubber-stamp', 'guess', 70),
  ('guess-the-dart-throw', 'guess', 80),
  ('guess-the-typewriter', 'guess', 90),
  ('guess-the-camera-flash', 'guess', 100),
  ('guess-the-vault-dial', 'guess', 110),
  ('guess-the-buzzer', 'guess', 120),
  ('guess-the-lightning', 'guess', 130),
  ('guess-the-comet', 'guess', 140),
  ('guess-the-magnifier', 'guess', 150),
  ('guess-the-hologram-scan', 'guess', 160),
  ('guess-the-ink-bloom', 'reveal', 90),
  ('guess-the-split-flap', 'reveal', 100),
  ('guess-the-stage-curtain', 'reveal', 110),
  ('guess-the-scratch-card', 'reveal', 120),
  ('guess-the-polaroid', 'reveal', 130),
  ('guess-the-clockwork-iris', 'reveal', 140),
  ('guess-the-sandstorm', 'reveal', 150),
  ('guess-the-hologram', 'reveal', 160),
  ('guess-the-envelope', 'reveal', 170),
  ('guess-the-constellation', 'reveal', 190),
  ('guess-the-mini-fireworks', 'celebration', 100),
  ('guess-the-ticker-tape', 'celebration', 110),
  ('guess-the-balloon-drop', 'celebration', 120),
  ('guess-the-golden-trophy', 'celebration', 130),
  ('guess-the-paper-cranes', 'celebration', 140),
  ('guess-the-stadium-wave', 'celebration', 150),
  ('guess-the-champagne', 'celebration', 160),
  ('guess-the-northern-lights', 'celebration', 170),
  ('guess-the-disco-ball', 'celebration', 180),
  ('guess-the-rocket-launch', 'celebration', 200),
  ('guess-the-blueprint', 'style', 300),
  ('guess-the-pop-comic', 'style', 350),
  ('guess-the-field-journal', 'style', 400),
  ('guess-the-swiss-poster', 'style', 450),
  ('guess-the-synthwave', 'style', 500)
) as v(id, category, price)
on conflict (id) do nothing;

commit;
