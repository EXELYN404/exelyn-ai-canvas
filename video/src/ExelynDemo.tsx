import {AbsoluteFill, Audio, interpolate, staticFile} from "remotion";
import {Background} from "./components/Background";
import {Intro} from "./components/Intro";
import {MacBookScene} from "./components/MacBookScene";
import {Outro} from "./components/Outro";
import {Sfx} from "./components/Sfx";
import {COLORS, DURATION, FONT, clamp} from "./theme";

const musicVolume = (frame: number) =>
  interpolate(
    frame,
    [0, 60, DURATION - 120, DURATION],
    [0, 0.5, 0.5, 0],
    clamp,
  );

export const ExelynDemo = () => (
  <AbsoluteFill style={{backgroundColor: COLORS.bg, fontFamily: FONT}}>
    <Background />
    <Intro />
    <MacBookScene />
    <Outro />
    <Audio src={staticFile("lo-fi.mp3")} loop volume={musicVolume} />
    <Sfx />
  </AbsoluteFill>
);
