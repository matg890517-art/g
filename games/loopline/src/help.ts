export const taxiHelp = ['Taxi', 'Completes one full lap, then takes the next available exit.'] as const;
export const deliveryHelp = ['Delivery truck', 'Completes two full laps, then takes the next available exit.'] as const;


type ScenePart =
  | { kind: 'vehicle'; asset: string; x: number; y: number; width: number; tilt: number; flip: boolean }
  | { kind: 'impact'; asset: string }
  | { kind: 'arrow' | 'marker' | 'cue'; text: string; x: number; y: number; tilt: number };
export interface HelpPage {
  key: string;
  title: string;
  rule: string;
  voice: string;
  scene: string;
  palette: readonly [string, string, string, string];
  parts: readonly ScenePart[];
}

export const helpPages: readonly HelpPage[] = [
  { key: "normal", title: "Normal Cars", rule: "Normal cars join the loop and keep driving unless marked for exit.", voice: "Nice day for a spin, isn’t it?", scene: "A blue car merges into an opening and traffic continues around the loop.", palette: ["#58a83c", "#2b7b41", "#2c6932", "#fff9e9"],
    parts: [
      { kind: "vehicle", asset: "blue", x: 47, y: 73, width: 22, tilt: 0, flip: false },
      { kind: "vehicle", asset: "mint", x: 71, y: 42, width: 15, tilt: 3, flip: true },
      { kind: "arrow", text: "➜", x: 46, y: 21, tilt: 180 },
      { kind: "arrow", text: "➜", x: 19, y: 53, tilt: 90 },
      { kind: "arrow", text: "➜", x: 75, y: 66, tilt: -35 },
    ]
  },
  { key: "crash", title: "Crashes", rule: "A collision ends the round.", voice: "That gap looked bigger from back there.", scene: "Two cars collide on the loop, marked by a small cartoon impact burst.", palette: ["#f77954", "#cf3c29", "#a33522", "#fff9ed"],
    parts: [
      { kind: "vehicle", asset: "blue", x: 41, y: 73, width: 22, tilt: 0, flip: false },
      { kind: "vehicle", asset: "red", x: 60, y: 73, width: 22, tilt: 0, flip: true },
      { kind: "impact", asset: "i-crash" },
    ]
  },
  { key: "exit", title: "Match the Exit", rule: "A marked car takes the exit that matches its color.", voice: "Blue sign, blue me. That’s my turn!", scene: "The blue-marked car turns toward a matching blue exit sign.", palette: ["#62c3ef", "#2280ba", "#24618a", "#f7fcff"],
    parts: [
      { kind: "vehicle", asset: "blue", x: 67, y: 60, width: 22, tilt: -12, flip: false },
      { kind: "marker", text: "MATCH", x: 57, y: 41, tilt: 0 },
      { kind: "arrow", text: "➜", x: 80, y: 48, tilt: -54 },
      { kind: "arrow", text: "➜", x: 91, y: 35, tilt: -15 },
    ]
  },
  { key: "taxi", title: "Taxi", rule: "A taxi completes one full lap, then takes the next available exit.", voice: "Buckle up! I’m taking the scenic route.", scene: "A yellow taxi follows the arrows around one lap.", palette: ["#ffe77c", "#ffb320", "#ca7813", "#402207"],
    parts: [
      { kind: "vehicle", asset: "taxi", x: 53, y: 74, width: 25, tilt: 0, flip: false },
      { kind: "cue", text: "↺ 1 LAP", x: 18, y: 19, tilt: 0 },
      { kind: "arrow", text: "➜", x: 46, y: 21, tilt: 180 },
      { kind: "arrow", text: "➜", x: 19, y: 53, tilt: 90 },
      { kind: "arrow", text: "➜", x: 75, y: 66, tilt: -35 },
    ]
  },
  { key: "delivery", title: "Delivery Truck", rule: "A delivery truck completes two full laps, then takes the next available exit.", voice: "Why two laps? I’ve got packages for the whole city!", scene: "A delivery truck follows the arrows around two laps.", palette: ["#ae86e8", "#744fb2", "#5a3c8c", "#fff8ff"],
    parts: [
      { kind: "vehicle", asset: "delivery", x: 53, y: 74, width: 27, tilt: 0, flip: false },
      { kind: "cue", text: "↺ 2 LAPS", x: 19, y: 19, tilt: 0 },
      { kind: "arrow", text: "➜", x: 46, y: 21, tilt: 180 },
      { kind: "arrow", text: "➜", x: 19, y: 53, tilt: 90 },
      { kind: "arrow", text: "➜", x: 75, y: 66, tilt: -35 },
    ]
  },
  { key: "ambulance", title: "Ambulance", rule: "An ambulance takes the first available exit after merging.", voice: "I’d stay for a lap, but I’m on call!", scene: "The ambulance follows the short route directly to the exit after merging.", palette: ["#54c5ac", "#25816f", "#206959", "#f4fffa"],
    parts: [
      { kind: "vehicle", asset: "ambulance", x: 65, y: 70, width: 24, tilt: -12, flip: false },
      { kind: "cue", text: "FIRST EXIT", x: 67, y: 41, tilt: 0 },
      { kind: "arrow", text: "➜", x: 80, y: 48, tilt: -54 },
      { kind: "arrow", text: "➜", x: 91, y: 35, tilt: -15 },
    ]
  },
  { key: "police", title: "Police", rule: "Police marks the nearest unmarked normal car ahead, then takes the first available exit.", voice: "You there, up ahead. Follow me, please.", scene: "One normal car in front of the police car is marked blue for exit.", palette: ["#668eba", "#365778", "#2c4262", "#fff9e7"],
    parts: [
      { kind: "vehicle", asset: "police", x: 42, y: 74, width: 23, tilt: 0, flip: false },
      { kind: "vehicle", asset: "blue", x: 67, y: 73, width: 20, tilt: -8, flip: false },
      { kind: "cue", text: "1 AHEAD", x: 51, y: 43, tilt: 0 },
      { kind: "marker", text: "1", x: 68, y: 56, tilt: 0 },
      { kind: "arrow", text: "➜", x: 54, y: 70, tilt: -6 },
    ]
  },
  { key: "fire", title: "Fire Truck", rule: "A fire truck marks up to two unmarked normal cars ahead, then takes the first available exit.", voice: "Make way! I can guide two cars out.", scene: "The fire truck marks the first and second normal cars ahead for exit.", palette: ["#f77954", "#cf3c29", "#a33522", "#fff9ed"],
    parts: [
      { kind: "vehicle", asset: "fire", x: 36, y: 74, width: 24, tilt: 0, flip: false },
      { kind: "vehicle", asset: "blue", x: 58, y: 73, width: 17, tilt: 0, flip: false },
      { kind: "vehicle", asset: "mint", x: 76, y: 67, width: 17, tilt: -12, flip: false },
      { kind: "cue", text: "UP TO 2 AHEAD", x: 54, y: 43, tilt: 0 },
      { kind: "marker", text: "1", x: 58, y: 57, tilt: 0 },
      { kind: "marker", text: "2", x: 76, y: 50, tilt: 0 },
    ]
  },
  { key: "garbage", title: "Garbage Truck", rule: "A garbage truck marks the nearest unmarked normal car behind, then takes the first available exit.", voice: "Hey, you back there! Come along on my rounds.", scene: "The recycling truck marks one normal car behind it; the arrow points backwards.", palette: ["#58a83c", "#2b7b41", "#2c6932", "#fff9e9"],
    parts: [
      { kind: "vehicle", asset: "blue", x: 37, y: 73, width: 20, tilt: 0, flip: false },
      { kind: "vehicle", asset: "garbage", x: 66, y: 73, width: 27, tilt: -4, flip: false },
      { kind: "cue", text: "1 BEHIND", x: 51, y: 43, tilt: 0 },
      { kind: "marker", text: "1", x: 37, y: 55, tilt: 0 },
      { kind: "arrow", text: "➜", x: 49, y: 59, tilt: 180 },
    ]
  },
  { key: "heavy", title: "Heavy Truck", rule: "A heavy truck needs a bigger gap to merge.", voice: "Wide load coming through. I brought my own personal space.", scene: "The long heavy truck is separated from the compact ahead by a clearly wider opening.", palette: ["#ffb873", "#e7782d", "#b9581d", "#fff8e8"],
    parts: [
      { kind: "vehicle", asset: "heavy", x: 46, y: 74, width: 35, tilt: 0, flip: false },
      { kind: "vehicle", asset: "mint", x: 80, y: 61, width: 16, tilt: -13, flip: false },
      { kind: "cue", text: "BIGGER GAP", x: 65, y: 44, tilt: 0 },
      { kind: "arrow", text: "➜", x: 68, y: 65, tilt: -14 },
    ]
  },
  { key: "skins", title: "Skins", rule: "Skins change how a vehicle looks, not how it drives.", voice: "New paint job. Still me behind the wheel.", scene: "A default car and a purple skin are shown side by side on the same road.", palette: ["#ae86e8", "#744fb2", "#5a3c8c", "#fff8ff"],
    parts: [
      { kind: "vehicle", asset: "blue", x: 35, y: 72, width: 22, tilt: 0, flip: false },
      { kind: "vehicle", asset: "sport", x: 69, y: 72, width: 24, tilt: -6, flip: false },
      { kind: "cue", text: "DEFAULT", x: 29, y: 41, tilt: 0 },
      { kind: "cue", text: "SKIN", x: 72, y: 41, tilt: 0 },
      { kind: "arrow", text: "➜", x: 51, y: 55, tilt: 0 },
    ]
  },
];
