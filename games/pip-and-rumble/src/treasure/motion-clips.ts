import { celebrationSeconds } from "./celebration";

export const CLIPS = {
  milo_wall_brace:{label:"Milo braces against a wall",seconds:1,loop:false,category:"Temple actions",actors:"milo"},
  toto_wall_brace:{label:"Toto braces against a wall",seconds:1,loop:false,category:"Temple actions",actors:"toto"},
  partner_celebrate:{label:"Paired celebration • fist bump",seconds:celebrationSeconds,loop:false,category:"Finish",actors:"both"},
  hand_boost:{label:"Hand boost • synchronized pair",seconds:1.2,loop:false,category:"Cooperation",actors:"both"},
  hand_boost_cancel:{label:"Hand boost • safe lowering",seconds:1.2,loop:false,category:"Cooperation",actors:"both"},
  milo_kick_door:{label:"Milo kicks a cracked door",seconds:.8,loop:false,category:"Temple actions",actors:"milo"},
  milo_kick_box:{label:"Milo kicks a small stone",seconds:1.35,loop:false,category:"Temple actions",actors:"milo"},
  milo_push_small:{label:"Milo pushes a small stone",seconds:1.8,loop:false,category:"Temple actions",actors:"milo"},
  toto_push_small:{label:"Toto pushes a small stone",seconds:2.5,loop:false,category:"Temple actions",actors:"toto"},
  plate_light_hold:{label:"Toto • Plant, hold and release the moon plate",seconds:2.3,loop:false,category:"Temple actions",actors:"toto"},
  plate_heavy_hold:{label:"Milo holds a heavy plate",seconds:2.0,loop:false,category:"Temple actions",actors:"milo"},
  milo_knockout:{label:"Milo’s rear knockout",seconds:1.1,loop:false,category:"Guardian & lift",actors:"milo"},
  guard_patrol:{label:"Guardian patrol and turn",seconds:5,loop:true,category:"Guardian & lift",actors:"both"},
  caught_reaction:{label:"Guardian spots Toto through glass",seconds:2,loop:false,category:"Guardian & lift",actors:"toto"},
  lift_ride:{label:"Ride the rising temple lift",seconds:2.6,loop:false,category:"Guardian & lift",actors:"both"},
  crystal_stone_drop:{label:"Crystal stone crosses a drop",seconds:3.2,loop:false,category:"Crystal Caves",actors:"toto"},
  crystal_glass_patrol:{label:"Moving lantern behind glass",seconds:5,loop:true,category:"Crystal Caves",actors:"both"},
  idle_loop:{label:"Breathing idle",seconds:2.4,loop:true,category:"Foundation",actors:"both"},
  idle_fidget_01:{label:"Idle glance • pose study",seconds:1.0,loop:false,category:"Foundation",actors:"both"},
  idle_fidget_02:{label:"Idle settle • pose study",seconds:1.0,loop:false,category:"Foundation",actors:"both"},
  move_start:{label:"First step",seconds:.13,loop:false,category:"Foundation",actors:"both"},
  walk_loop:{label:"Walk / low speed",seconds:1.0,loop:true,category:"Foundation",actors:"both"},
  run_loop:{label:"Run",seconds:.62,loop:true,category:"Foundation",actors:"both"},
  brake_stop:{label:"Brake and settle",seconds:.17,loop:false,category:"Foundation",actors:"both"},
  turn_180:{label:"Plant and turn",seconds:.13,loop:false,category:"Foundation",actors:"both"},
  jump_anticipate:{label:"Takeoff compression",seconds:.07,loop:false,category:"Jump",actors:"both"},
  jump_rise:{label:"Jump rise",seconds:.24,loop:false,category:"Jump",actors:"both"},
  jump_apex:{label:"Jump apex",seconds:.13,loop:false,category:"Jump",actors:"both"},
  jump_fall:{label:"Jump fall",seconds:.25,loop:false,category:"Jump",actors:"both"},
  land_soft:{label:"Soft landing",seconds:.13,loop:false,category:"Jump",actors:"both"},
  land_hard:{label:"Heavy landing",seconds:.22,loop:false,category:"Jump",actors:"both"},
  edge_balance:{label:"Ledge balance • pose study",seconds:1.8,loop:true,category:"Foundation",actors:"both"},
  exit_wait:{label:"At the treasure • call your partner",seconds:1.4,loop:true,category:"Finish",actors:"both"},
  exit_duo:{label:"Shared treasure • open the chest",seconds:2.1,loop:false,category:"Finish",actors:"both"},
  exit_enter:{label:"Reach the treasure",seconds:.22,loop:false,category:"Finish",actors:"both"},
  victory_loop:{label:"Shared victory",seconds:2.1,loop:false,category:"Finish",actors:"both"},
  milo_push_large:{label:"Brace and shove",seconds:1.1,loop:true,category:"Cooperation",actors:"milo"},
  toto_narrow_passage:{label:"Narrow passage",seconds:.85,loop:true,category:"Cooperation",actors:"toto"},
  partner_push:{label:"Toto slowly pushes Milo",seconds:2,loop:false,category:"Cooperation",actors:"both"},
  partner_push_reverse:{label:"Milo slowly pushes Toto",seconds:2,loop:false,category:"Cooperation",actors:"both"},
  partner_support:{label:"Toto balances on Milo",seconds:2,loop:false,category:"Cooperation",actors:"both"},
  partner_support_reverse:{label:"Milo balances on Toto",seconds:2,loop:false,category:"Cooperation",actors:"both"},
} as const;

export type ClipId=keyof typeof CLIPS;

// Seven behaviors; the shove is shown in both directions.
export const SPECIAL_CLIPS=[
  "milo_kick_door","partner_support","partner_support_reverse","partner_push","partner_push_reverse",
  "plate_light_hold","partner_celebrate","exit_duo",
] as const satisfies readonly ClipId[];
