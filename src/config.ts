export const COLS = 19;
export const TILE = 1;
export const TERRAIN_WIDTH = 26;
export const TRAFFIC_WIDTH = 27;
export const HOP_DURATION = 0.145;
export const HOP_HEIGHT = 0.52;
export const LOG_TOP = 0.27;
export const LILY_TOP = 0.12;
export const START_ROW = 0;
export const EAGLE_WARN = 9;
export const EAGLE_CATCH = 12.5;
export const SAVE_KEY = 'crossy-road-save-v1';
export const SOUND_KEY = 'crossy-road-sound';

export interface CharacterDef {
  id: string;
  name: string;
  line: string;
  price: number;
  color: string;
}

export const CHARACTERS: CharacterDef[] = [
  { id: 'chicken', name: '小鸡', line: '一切史诗旅程的起点', price: 0, color: '#f7f2e2' },
  { id: 'frog', name: '青蛙', line: '池塘边最灵活的跳跃者', price: 20, color: '#5fbf4a' },
  { id: 'penguin', name: '企鹅', line: '走路摇摆，过马路不慌', price: 40, color: '#2b3547' },
  { id: 'cat', name: '橘猫', line: '九条命？这里只算一条', price: 70, color: '#f28f2e' },
  { id: 'dog', name: '柴犬', line: '闻着金币味一路向前', price: 100, color: '#d9a05a' },
  { id: 'robot', name: '机器人', line: '精确计算每一次起跳', price: 150, color: '#8fa6b8' },
  { id: 'dino', name: '小恐龙', line: '史前巨兽也怕火车', price: 220, color: '#57b857' },
  { id: 'unicorn', name: '独角兽', line: '踩着彩虹横穿马路', price: 300, color: '#f6d7e8' },
];

export const CHARACTER_BY_ID = new Map(CHARACTERS.map((character) => [character.id, character]));
