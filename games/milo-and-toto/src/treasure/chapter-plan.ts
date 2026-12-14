export const chapterNames=["Jungle Edge","Treetop Canopy","Outer Temple Ruins","Lost Treasure Sanctum"] as const;
export const plannedRoomNames=["Jungle Courtyard","Sunlit Ruins","Totem Chamber","Overgrown Bridge","Sunken Gatehouse","Mossy Archway","Canopy Walkway","Viper Hollow","Swinging Logs","Twin Totem Path","Vine Ziplines","Canopy Watchtower","Cracked Stairway","Mossy Pool","Rolling Stone Alley","Double Lever Terrace","Serpent Courtyard","Temple Courtyard Gate","Mirroring Ruins","Totem Gauntlet","Crumbling Stone Bridge","Three-Gem Vault","Jungle Pillar Ascent","The Lost Treasure"] as const;
export const rebuiltRooms=24;
export const chapterOf=(id:number)=>Math.min(chapterNames.length-1,Math.max(0,Math.floor((id-1)/6)));
