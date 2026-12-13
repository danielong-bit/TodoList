---
name: finesse-ui
description: Convert design terminology into executable dual-mode CSS design tokens, wireframe-first layouts, and decoupled reusable React/Tailwind UI components.
---

# UI Design Skill (/finesse-ui)

When implementing UI from a `/finesse-term` specification, strictly enforce these engineering rules:

1. **Skeleton Before Data**:
   - Build the fixed grid wireframe first (`88px` left rail, fluid center grid, `292px` right aside) with explicit slot proportions before populating content.
2. **Zero Hardcoded Values — Semantic Token Binding Only**:
   - Define `:root` (Light) and `[data-theme="dark"]` CSS custom properties:
     `--surface`, `--card`, `--ink`, `--muted`, `--lime`, `--r`, `--gap`.
   - Every component must reference `var(--card)`, `var(--ink)`, `var(--lime)`, `var(--r)`. Changing `--r` or toggling theme must propagate globally with zero component edits.
3. **Decoupled Data-Driven Components**:
   - Separate visual styling from data props (`label`, `value`, `max`, `slots`).
   - Support automatic Light/Dark stroke & fill inversion while keeping the brand accent (`--lime`) constant.
4. **Motion & State Continuity**:
   - Never unmount/remount charts on filter change; animate heights/arcs in place.
   - Use a single shared state source so selecting an item (e.g., stacked project card) triggers simultaneous number interpolation, bar morphing, and donut arc transitions.
