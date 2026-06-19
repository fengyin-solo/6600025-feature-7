export interface CanFrame {
  id: string;
  timestamp: number;
  arbitrationId: number;
  dlc: number;
  data: string;
  decoded: Record<string, number>;
  direction: 'RX' | 'TX';
}

export interface DbcSignal {
  name: string;
  startBit: number;
  bitLength: number;
  factor: number;
  offset: number;
  unit: string;
  minValue: number;
  maxValue: number;
  messageId: number;
}

export interface DbcMessage {
  id: number;
  name: string;
  dlc: number;
  sender: string;
  signals: DbcSignal[];
}

export interface BusStats {
  totalFrames: number;
  rxCount: number;
  txCount: number;
  errorCount: number;
  busLoad: number;
  lastUpdate: number;
}

export interface SignalDiff {
  name: string;
  oldValue?: number;
  newValue?: number;
  unit?: string;
}

export interface FrameDecodeDiff {
  frameId: string;
  arbitrationId: number;
  oldDecoded: Record<string, number>;
  newDecoded: Record<string, number>;
  signalDiffs: SignalDiff[];
  changeType: 'added' | 'removed' | 'modified' | 'unchanged';
}

export interface DbcChangeSummary {
  previousDbcName: string;
  newDbcName: string;
  previousMessageCount: number;
  newMessageCount: number;
  previousSignalCount: number;
  newSignalCount: number;
  totalFrames: number;
  changedFrameCount: number;
  newlyDecodedCount: number;
  noLongerDecodedCount: number;
  modifiedCount: number;
  unchangedCount: number;
  frameDiffs: FrameDecodeDiff[];
  newMessages: { id: number; name: string; signalCount: number }[];
  removedMessages: { id: number; name: string; signalCount: number }[];
  newSignalNames: string[];
  removedSignalNames: string[];
  timestamp: number;
}
