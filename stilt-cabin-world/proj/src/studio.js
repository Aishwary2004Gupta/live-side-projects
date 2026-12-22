// The stage every world stands on, and the menu too. Change it here and it changes everywhere.
export const STUDIO = {
  floor: '#222325',       // floor under and around the block
  far: '#17181a',         // floor in the distance, also the colour of the page before anything is drawn
  line: '#3b3c3f',        // hairlines between the floor tiles
  lineStrength: 0.55,     // 0 hides them
  tiles: 5,               // floor tiles along one side of the block
  vignette: 0.8,          // brightness in the corners
  // the block floats: distance to the floor, how far it rises and sinks (world units), and seconds for one round
  hover: { gap: 1.5, sway: 0.17, period: 6.5 },
};
