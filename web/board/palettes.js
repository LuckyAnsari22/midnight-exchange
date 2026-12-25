// Three candidate palettes, 16 colours each. Lucky picks one, then the other two go.
// Every palette has the same 16 jobs, so the room is drawn once.
export const JOBS = ["ink", "night", "dusk", "slate", "moon", "lamp", "lampCore", "umber", "rust", "clay", "amber", "honey", "skinDark", "skin", "cloth", "clothDark"];
export const PALETTES = {
  // The white-green of a tube light at 2 am, against turmeric and brass.
  tube: ["#0b1220", "#14243a", "#20405a", "#3a6a80", "#7fa9ae", "#c8f5cf", "#f6fff0", "#2a1a1e", "#5c2f22", "#a0592a", "#dc9a3c", "#ffdf8e", "#7a4a3c", "#c78a62", "#8c3b45", "#4a2338"],
  // A phone screen in the dark: cobalt and ice, against marigold, with rani pink.
  screen: ["#080d26", "#121d4f", "#1f3580", "#3f62bd", "#8fb0ee", "#c9ecff", "#ffffff", "#2a1210", "#66231a", "#b4481c", "#ee9424", "#ffd873", "#7d4438", "#c98860", "#c02f6c", "#62194a"],
  // One bare bulb with no shade: sour yellow on grey-blue, against copper.
  bulb: ["#12151a", "#1f2a35", "#344754", "#5a7280", "#a0b1b4", "#eef06a", "#ffffd8", "#241614", "#52291c", "#8f4524", "#cc7636", "#f3bd7c", "#6a4334", "#b57d5a", "#4d6b4e", "#2b3d34"],
};
