import {Composition} from "remotion";
import {ExelynDemo} from "./ExelynDemo";
import {DURATION, FPS, HEIGHT, WIDTH} from "./theme";

export const RemotionRoot = () => (
  <Composition
    id="ExelynDemo"
    component={ExelynDemo}
    durationInFrames={DURATION}
    fps={FPS}
    width={WIDTH}
    height={HEIGHT}
  />
);
