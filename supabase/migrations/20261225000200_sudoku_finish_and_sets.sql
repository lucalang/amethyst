-- Sudoku: a new category (finishing touches), two art styles, two grids, one font and seven sets. Visual only.
insert into public.cosmetic_items (id, kind, game, category, price, rarity)
values
  ('sudoku-penned', 'game', 'sudoku', 'font', 1760, 'uncommon'),
  ('sudoku-stitched', 'game', 'sudoku', 'grid', 2080, 'uncommon'),
  ('sudoku-drafted', 'game', 'sudoku', 'grid', 2240, 'uncommon'),
  ('sudoku-red-pen', 'game', 'sudoku', 'finish', 1920, 'uncommon'),
  ('sudoku-dots', 'game', 'sudoku', 'finish', 2080, 'uncommon'),
  ('sudoku-tea-ring', 'game', 'sudoku', 'finish', 2080, 'uncommon'),
  ('sudoku-carriage', 'game', 'sudoku', 'finish', 2240, 'uncommon'),
  ('sudoku-carbon', 'game', 'sudoku', 'finish', 2400, 'uncommon'),
  ('sudoku-abacus', 'game', 'sudoku', 'finish', 2560, 'uncommon'),
  ('sudoku-letterpress', 'game', 'sudoku', 'style', 6400, 'legendary'),
  ('sudoku-pocket', 'game', 'sudoku', 'style', 7200, 'legendary')
on conflict (id) do nothing;

insert into public.cosmetic_sets (id, game) values
  ('sudoku-set-sunday-paper', 'sudoku'),
  ('sudoku-set-tea-house', 'sudoku'),
  ('sudoku-set-night-watch', 'sudoku'),
  ('sudoku-set-drafting-table', 'sudoku'),
  ('sudoku-set-schoolroom', 'sudoku'),
  ('sudoku-set-post-room', 'sudoku'),
  ('sudoku-set-homework', 'sudoku')
on conflict (id) do nothing;
insert into public.cosmetic_set_items (set_id, item_id) values
  ('sudoku-set-sunday-paper', 'sudoku-newspaper'),
  ('sudoku-set-sunday-paper', 'sudoku-penned'),
  ('sudoku-set-sunday-paper', 'sudoku-red-pen'),
  ('sudoku-set-tea-house', 'sudoku-washi'),
  ('sudoku-set-tea-house', 'sudoku-elegant'),
  ('sudoku-set-tea-house', 'sudoku-tea-ring'),
  ('sudoku-set-night-watch', 'sudoku-midnight'),
  ('sudoku-set-night-watch', 'sudoku-spotlight'),
  ('sudoku-set-night-watch', 'sudoku-dots'),
  ('sudoku-set-drafting-table', 'sudoku-blueprint'),
  ('sudoku-set-drafting-table', 'sudoku-code-mono'),
  ('sudoku-set-drafting-table', 'sudoku-drafted'),
  ('sudoku-set-schoolroom', 'sudoku-chalkboard'),
  ('sudoku-set-schoolroom', 'sudoku-pencil-print'),
  ('sudoku-set-schoolroom', 'sudoku-abacus'),
  ('sudoku-set-post-room', 'sudoku-kraft'),
  ('sudoku-set-post-room', 'sudoku-typewriter'),
  ('sudoku-set-post-room', 'sudoku-stitched'),
  ('sudoku-set-post-room', 'sudoku-carriage'),
  ('sudoku-set-homework', 'sudoku-notebook'),
  ('sudoku-set-homework', 'sudoku-amber'),
  ('sudoku-set-homework', 'sudoku-carbon')
on conflict do nothing;
