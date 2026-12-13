---
name: finesse-term
description: Analyze dashboard reference images or natural-language UI ideas and translate them into precise design-system terminology, separating global rules, component rules, and variable content.
---

# Terminology Skill (/finesse-term)

When given a UI reference image or natural-language feature description, do NOT write code yet. Instead, output a structured Design Language Audit using professional UI/UX terminology across 4 dimensions:

1. **Layout & Visual Hierarchy**
   - Define the grid skeleton (e.g., Asymmetric Bento Grid, fixed rails vs fluid `fr` tracks, gap scale, visual anchor order).
2. **Color Roles & Surface Hierarchy**
   - Assign strict functional roles (Canvas Surface, Card Container, Primary Ink, Muted Ink, Shared Accent).
   - Define surface separation (tonal shift, border-radius scale, 1px subtle border).
3. **Geometry & Data Visualization Language**
   - Identify shared geometric DNA (e.g., 999px full-capsule silhouettes, segmented meters vs paired bars, endpoint indicators).
   - Specify mathematical data-to-visual mapping formulas (e.g., `filled = round(clamp(value / max, 0, 1) * 9)`).
4. **States & Micro-Interactions**
   - Define in-place write-backs, smooth coordinate-preserving chart transitions, and shared-state multi-view synchronization.

### Mandatory Separation
Always categorize your output into:
- **Global Constraints** (Grid tracks, semantic tokens, radius, spacing)
- **Component-Specific Rules** (Slot count, dashed empty strokes, hover washes)
- **Variable Content** (Labels, numbers, datasets, project names)
