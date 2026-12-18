import { View } from 'react-native';

import { Tip } from '@/components/bits';
import { Button } from '@/components/button';

/**
 * The web preview has no bay to stand in front of, so it does not pretend to
 * have a camera either. Same props, same import path — Metro picks this file
 * for web and the screen does not know the difference.
 */
export function Scanner({ onNoCamera }: { onCode: (bayId: string) => void; onNoCamera?: () => void }) {
  return (
    <View>
      <Tip icon="qr">
        Scanning is a phone thing — the camera is not available in this preview. Type a bay ID to
        walk the rest of the flow.
      </Tip>
      {onNoCamera ? (
        <View style={{ marginTop: 16 }}>
          <Button label="Type the bay ID instead" tone="line" onPress={onNoCamera} />
        </View>
      ) : null}
    </View>
  );
}
