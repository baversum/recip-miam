---
title: Weekly meal plan
---

Plan the week in three steps:

1. **Meal plan**: tick the recipes planned for the week and say how many meals each one must cover.
2. **People**: set how many people eat each meal.
3. **Shopping list**: the tool fetches the recipes from the repository, scales the quantities (people ÷ recipe servings × number of meals) and merges everything into a single list, ready to copy or download as Markdown.

Quantities are read automatically from the ingredient tables. "To taste" entries (salt, pepper...) are grouped separately, to adjust from your pantry. Aggregation works on exact names: "Chicken" and "Chicken thighs" stay two separate lines.

<style>
#meal-planner {
  border: 1px solid rgba(0, 0, 0, 0.12);
  border-radius: 0.4rem;
  padding: 0.9rem 1.1rem 1rem;
  margin-top: 1.2em;
}
.mp-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
  align-items: center;
  margin-bottom: 0.8rem;
}
#meal-planner button {
  border: 1px solid #ff7043;
  border-radius: 0.25rem;
  padding: 0.35rem 0.85rem;
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  background: transparent;
  color: #ff7043;
  cursor: pointer;
}
#meal-planner button:hover { background: rgba(255, 112, 67, 0.12); }
#meal-planner button:disabled { opacity: 0.45; cursor: not-allowed; }
#meal-planner .mp-go { background: #ff7043; color: #fff; }
#meal-planner .mp-go:hover { background: #f4511e; }
#meal-planner .mp-go:disabled { background: #ff7043; color: #fff; }
.mp-people { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.85rem; }
#meal-planner input[type="number"] {
  width: 4.2rem;
  padding: 0.25rem 0.4rem;
  border: 1px solid rgba(0, 0, 0, 0.2);
  border-radius: 0.25rem;
  background: transparent;
}
#meal-planner input[type="checkbox"] { accent-color: #ff7043; }
.mp-group {
  border: 1px solid rgba(0, 0, 0, 0.12);
  border-radius: 0.4rem;
  margin: 0 0 0.8rem;
  padding: 0.4rem 0.9rem 0.6rem;
}
.mp-group legend { font-weight: 700; padding: 0 0.35rem; }
.mp-item { display: inline-flex; align-items: center; gap: 0.35rem; margin: 0.25rem 1.2rem 0.25rem 0; }
.mp-item .mp-meals { display: inline-flex; align-items: center; gap: 0.3rem; font-size: 0.8rem; opacity: 0.85; }
.mp-item .mp-meals input { width: 3.2rem; }
#meal-planner label { cursor: pointer; }
#mp-status { font-size: 0.8rem; opacity: 0.75; min-height: 1.2em; margin: 0.4rem 0 0; }
#mp-result h2 { margin-top: 1.5em; }
#mp-result table { border-collapse: collapse; width: 100%; margin: 1em 0; }
#mp-result th, #mp-result td { border: 1px solid rgba(0, 0, 0, 0.14); padding: 0.4em 0.6em; text-align: left; vertical-align: top; }
#mp-result th { background: rgba(0, 0, 0, 0.05); }
[data-md-color-scheme="slate"] #meal-planner,
[data-md-color-scheme="slate"] .mp-group { border-color: rgba(255, 255, 255, 0.18); }
[data-md-color-scheme="slate"] #meal-planner input[type="number"] { border-color: rgba(255, 255, 255, 0.25); color: inherit; }
[data-md-color-scheme="slate"] #mp-result th, [data-md-color-scheme="slate"] #mp-result td { border-color: rgba(255, 255, 255, 0.2); }
[data-md-color-scheme="slate"] #mp-result th { background: rgba(255, 255, 255, 0.06); }
</style>

<div id="meal-planner">
  <noscript><p>This tool requires JavaScript.</p></noscript>
  <div class="mp-toolbar">
    <label class="mp-people" for="mp-people">Number of people:
      <input type="number" id="mp-people" min="1" max="20" value="4">
    </label>
    <button type="button" class="mp-go" id="mp-generate">Generate the meal plan and shopping list</button>
    <button type="button" id="mp-copy">Copy</button>
    <button type="button" id="mp-download">Download (.md)</button>
  </div>
  <div id="mp-list"></div>
  <p id="mp-status" role="status"></p>
  <div id="mp-result"></div>
</div>
