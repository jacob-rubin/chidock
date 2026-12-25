import { useEffect, useRef, useState } from 'react';
import { Keyboard, LayoutAnimation, type KeyboardEvent } from 'react-native';

/** How much of the screen's bottom the keyboard covers. Views that use it move with the keyboard. */
export function useKeyboardHeight(): number {
  const [height, setHeight] = useState(() => Keyboard.metrics()?.height ?? 0);
  const latest = useRef(height);

  useEffect(() => {
    const moveTo = (nextHeight: number, { duration }: KeyboardEvent) => {
      // iOS repeats the height it already sent. An animation for it would wait for the next
      // layout and slide the results out from under the rider's finger.
      if (nextHeight === latest.current) return;
      latest.current = nextHeight;
      if (duration > 0) {
        LayoutAnimation.configureNext({
          duration,
          update: { type: LayoutAnimation.Types.keyboard },
        });
      }
      setHeight(nextHeight);
    };
    const subscriptions = [
      Keyboard.addListener('keyboardWillShow', (event) =>
        moveTo(event.endCoordinates.height, event),
      ),
      Keyboard.addListener('keyboardWillHide', (event) => moveTo(0, event)),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, []);

  return height;
}
