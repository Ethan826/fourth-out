/-!
Keeping games: each proposed act has an identifier of its own.

The model has the rules for saving in `docs/plans/2026-12-29-keeping-games-design.md`. A file is a
list of entries, newest first, and `[]` is a game with its setup only. The theorems cover any number of taps,
restarts, failed saves, lost answers, late requests and old copies put back.

What the model assumes:
- 16 random bytes never repeat (`fresh`).
- Another program puts back only a text that the file once had (`restores`).
- A file is replaced whole or not at all. The tests of the disk services back this.

Check it with Lean 4.37.1: `lean docs/proofs/Saves.lean`. It prints the axioms of each theorem, which are
`propext` and `Quot.sound`.
-/

namespace Saves

structure Entry where
  key : Nat              -- the random identifier of one proposal
  tap : Nat              -- which tap of the scorer it is for; no rule below compares it in a file
  parent : Option Nat    -- the newest entry that the proposal was made on
deriving DecidableEq

abbrev File := List Entry
def newest (f : File) : Option Nat := f.head?.map Entry.key

/-- `copies` has every text the file ever had. `issued` has every proposal with the game it was made on. -/
structure State where
  file : File
  held : Option File
  copies : List File
  issued : List (Entry × File)

def start : State := ⟨[], none, [[]], []⟩

/-- What the program holds after a write: nothing, the old game or the new one. -/
def After (held : Option File) (old new : File) : Prop := held = none ∨ held = some old ∨ held = some new

inductive Step : State → State → Prop
  /-- Opening reads the file. -/
  | opens (s) : Step s { s with held := some s.file }
  /-- A restart, a kill before the write, a failed save or an unclear one. -/
  | closes (s) : Step s { s with held := none }
  /-- A tap is proposed, for the first time or again. No earlier proposal of the same tap is in the game. -/
  | proposes (s) (g : File) (k t : Nat) (hheld : s.held = some g)
      (fresh : ∀ p ∈ s.issued, p.1.key ≠ k)
      (lookup : ∀ x ∈ g, ∀ p ∈ s.issued, p.1.tap = t → x.key ≠ p.1.key) :
      Step s { s with issued := (⟨k, t, newest g⟩, g) :: s.issued }
  /-- Any proposal ever made may arrive, at any time and any number of times. The answer may be lost, and the program may die after the write. -/
  | writes (s) (f : File) (p : Entry × File) (h : Option File) (hp : p ∈ s.issued)
      (hheld : s.held = some f) (sameFile : s.file = f) (sameNewest : p.1.parent = newest f)
      (after : After h f (p.1 :: f)) :
      Step s { s with file := p.1 :: f, held := h, copies := (p.1 :: f) :: s.copies }
  /-- Another program puts back any text that the file once had. -/
  | restores (s) (c : File) (hc : c ∈ s.copies) : Step s { s with file := c }

inductive Reachable : State → Prop
  | start : Reachable start
  | step {s t} : Reachable s → Step s t → Reachable t

structure Sound (s : State) : Prop where
  file : s.file ∈ s.copies
  held : ∀ f, s.held = some f → f ∈ s.copies
  made : ∀ e f, (e :: f) ∈ s.copies → f ∈ s.copies ∧ (e, f) ∈ s.issued
  unique : ∀ p ∈ s.issued, ∀ q ∈ s.issued, p.1.key = q.1.key → p = q
  on : ∀ p ∈ s.issued, p.2 ∈ s.copies ∧ p.1.parent = newest p.2 ∧ ∀ x ∈ p.2, x.tap ≠ p.1.tap

/-- A file is determined by its newest entry. -/
theorem determined {s} (h : Sound s) {f g : File} (hf : f ∈ s.copies) (hg : g ∈ s.copies)
    (same : newest f = newest g) : f = g := by
  cases f with
  | nil => cases g with
    | nil => rfl
    | cons b g => simp [newest] at same
  | cons a f => cases g with
    | nil => simp [newest] at same
    | cons b g =>
      have key : a.key = b.key := by simpa [newest] using same
      have := h.unique _ (h.made a f hf).2 _ (h.made b g hg).2 key
      simp only [Prod.mk.injEq] at this
      rw [this.1, this.2]

/-- Every entry of a file was proposed. -/
theorem proposed {s} (h : Sound s) : ∀ f, f ∈ s.copies → ∀ x ∈ f, ∃ g, (x, g) ∈ s.issued := by
  intro f
  induction f with
  | nil => intro _ x hx; cases hx
  | cons e f ih =>
    intro hf x hx
    cases hx with
    | head => exact ⟨f, (h.made e f hf).2⟩
    | tail _ hx => exact ih (h.made e f hf).1 x hx

theorem inv_start : Sound start := by
  constructor <;> simp [start]

theorem inv_step {s t} (h : Sound s) (st : Step s t) : Sound t := by
  cases st with
  | opens => exact ⟨h.file, (by intro f hf; cases hf; exact h.file), h.made, h.unique, h.on⟩
  | closes => exact ⟨h.file, (by intro f hf; cases hf), h.made, h.unique, h.on⟩
  | restores c hc => exact ⟨hc, h.held, h.made, h.unique, h.on⟩
  | proposes g k t hheld fresh lookup =>
    have hg := h.held g hheld
    refine ⟨h.file, h.held, ?_, ?_, ?_⟩
    · intro e f hf; exact ⟨(h.made e f hf).1, List.mem_cons_of_mem _ (h.made e f hf).2⟩
    · intro p hp q hq key
      cases hp with
      | head => cases hq with
        | head => rfl
        | tail _ hq => exact absurd key.symm (fresh q hq)
      | tail _ hp => cases hq with
        | head => exact absurd key (fresh p hp)
        | tail _ hq => exact h.unique p hp q hq key
    · intro p hp
      cases hp with
      | head =>
        refine ⟨hg, rfl, ?_⟩
        intro x hx same
        obtain ⟨g', hx'⟩ := proposed h g hg x hx
        exact lookup x hx (x, g') hx' same rfl
      | tail _ hp => exact h.on p hp
  | writes f p r hp hheld sameFile sameNewest after =>
    have hf := h.held f hheld
    have on := h.on p hp
    have same : f = p.2 := determined h hf on.1 (by rw [← sameNewest, on.2.1])
    refine ⟨List.mem_cons_self, ?_, ?_, h.unique, ?_⟩
    · intro g hg
      rcases after with a | a | a
      · rw [a] at hg; cases hg
      · rw [a] at hg; cases hg; exact List.mem_cons_of_mem _ hf
      · rw [a] at hg; cases hg; exact List.mem_cons_self
    · intro e g hg
      cases hg with
      | head => exact ⟨List.mem_cons_of_mem _ hf, by rw [same]; exact hp⟩
      | tail _ hg => exact ⟨List.mem_cons_of_mem _ (h.made e g hg).1, (h.made e g hg).2⟩
    · intro q hq; exact ⟨List.mem_cons_of_mem _ (h.on q hq).1, (h.on q hq).2⟩

theorem inv {s} (r : Reachable s) : Sound s := by
  induction r with
  | start => exact inv_start
  | step _ st ih => exact inv_step ih st

/-- No text the file ever had records one tap twice. -/
theorem tap_at_most_once {s} (r : Reachable s) : ∀ f ∈ s.copies, (f.map Entry.tap).Nodup := by
  have h := inv r
  intro f
  induction f with
  | nil => intro _; simp
  | cons e f ih =>
    intro hf
    have m := h.made e f hf
    simp only [List.map_cons, List.nodup_cons, List.mem_map]
    exact ⟨fun ⟨x, hx, same⟩ => (h.on _ m.2).2.2 x hx same, ih m.1⟩

/-- No identifier names two acts, in any two texts the file ever had. -/
theorem identifier_names_one_act {s} (r : Reachable s) {f g : File} (hf : f ∈ s.copies) (hg : g ∈ s.copies)
    {x y : Entry} (hx : x ∈ f) (hy : y ∈ g) (key : x.key = y.key) : x = y := by
  have h := inv r
  obtain ⟨_, a⟩ := proposed h f hf x hx
  obtain ⟨_, b⟩ := proposed h g hg y hy
  exact congrArg Prod.fst (h.unique _ a _ b key)

/-- The model is not empty: a game with two acts, from two taps, can be reached. -/
theorem two_acts : ∃ s, Reachable s ∧ s.file.length = 2 := by
  let a : Entry := ⟨0, 0, none⟩
  let b : Entry := ⟨1, 1, some 0⟩
  have s1 := Reachable.step .start (.opens start)
  have s2 := Reachable.step s1 (.proposes _ [] 0 0 rfl (by simp [start]) (by simp))
  have s3 := Reachable.step s2 (.writes _ [] (a, []) (some [a]) (by simp [a, newest]) rfl rfl rfl (.inr (.inr rfl)))
  have s4 := Reachable.step s3 (.proposes _ [a] 1 1 rfl (by simp [start]) (by simp [start]))
  exact ⟨_, Reachable.step s4 (.writes _ [a] (b, [a]) none (by simp [a, b, newest]) rfl rfl rfl (.inl rfl)), rfl⟩

#print axioms tap_at_most_once
#print axioms identifier_names_one_act
#print axioms two_acts

end Saves
