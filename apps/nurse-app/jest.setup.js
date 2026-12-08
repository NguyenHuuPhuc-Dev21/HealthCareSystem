// Cờ mock giờ mặc định TẮT (src/lib/env.ts — chỉ bật khi = 'true', để bản release không lỡ chạy mock).
// Test đơn vị vẫn chạy trên dữ liệu mock như trước; test nào cần nhánh API thật tự đặt cờ = 'false'.
for (const flag of [
  'USE_MOCK_SHIFTS',
  'USE_MOCK_AVAILABILITY',
  'USE_MOCK_JOB_BOARD',
  'USE_MOCK_WALLET',
  'USE_MOCK_TRUST_SCORE',
  'USE_MOCK_REVIEWS',
  'USE_MOCK_DISPUTES',
  'USE_MOCK_CHAT',
  'USE_MOCK_NOTIFICATIONS',
]) {
  if (process.env[flag] === undefined) process.env[flag] = 'true';
}

jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js')
);

// Encrypted Storage mock
jest.mock('react-native-encrypted-storage', () => ({
  setItem: jest.fn().mockResolvedValue(undefined),
  getItem: jest.fn().mockResolvedValue(null),
  removeItem: jest.fn().mockResolvedValue(undefined),
  clear: jest.fn().mockResolvedValue(undefined),
}));

// Firebase App & Messaging mocks
jest.mock('@react-native-firebase/app', () => ({
  initializeApp: jest.fn(),
}));

const mockMessagingInstance = {
  requestPermission: jest.fn().mockResolvedValue(1),
  getToken: jest.fn().mockResolvedValue('mock-fcm-token-12345'),
  deleteToken: jest.fn().mockResolvedValue(true),
  onTokenRefresh: jest.fn((callback) => {
    return () => {};
  }),
  onMessage: jest.fn((callback) => {
    return () => {};
  }),
  getInitialNotification: jest.fn().mockResolvedValue(null),
  setBackgroundMessageHandler: jest.fn(),
};

const mockMessaging = () => mockMessagingInstance;
mockMessaging.AuthorizationStatus = {
  NOT_DETERMINED: -1,
  DENIED: 0,
  AUTHORIZED: 1,
  PROVISIONAL: 2,
};

jest.mock('@react-native-firebase/messaging', () => mockMessaging);

// Notifee mock
jest.mock('@notifee/react-native', () => ({
  createChannel: jest.fn().mockResolvedValue('radar'),
  displayNotification: jest.fn().mockResolvedValue('notif-id-1'),
  createTriggerNotification: jest.fn().mockResolvedValue('trigger-notif-1'),
  cancelNotification: jest.fn().mockResolvedValue(undefined),
  cancelTriggerNotification: jest.fn().mockResolvedValue(undefined),
  getTriggerNotificationIds: jest.fn().mockResolvedValue([]),
  getInitialNotification: jest.fn().mockResolvedValue(null),
  onForegroundEvent: jest.fn(() => () => {}),
  onBackgroundEvent: jest.fn(),
  AndroidImportance: {
    DEFAULT: 3,
    HIGH: 4,
  },
  TriggerType: {
    TIMESTAMP: 0,
    INTERVAL: 1,
  },
  EventType: {
    DISMISSED: 0,
    PRESS: 1,
    ACTION_PRESS: 2,
  },
}));

// react-native-svg mock for lucide-react-native & SVG charts
jest.mock('react-native-svg', () => {
  const React = require('react');
  const createComponent = (name) => (props) => React.createElement(name, props, props.children);
  return {
    __esModule: true,
    default: createComponent('Svg'),
    Svg: createComponent('Svg'),
    Circle: createComponent('Circle'),
    Ellipse: createComponent('Ellipse'),
    G: createComponent('G'),
    Text: createComponent('Text'),
    TSpan: createComponent('TSpan'),
    TextPath: createComponent('TextPath'),
    Path: createComponent('Path'),
    Polygon: createComponent('Polygon'),
    Polyline: createComponent('Polyline'),
    Line: createComponent('Line'),
    Rect: createComponent('Rect'),
    Use: createComponent('Use'),
    Image: createComponent('Image'),
    Symbol: createComponent('Symbol'),
    Defs: createComponent('Defs'),
    LinearGradient: createComponent('LinearGradient'),
    RadialGradient: createComponent('RadialGradient'),
    Stop: createComponent('Stop'),
    ClipPath: createComponent('ClipPath'),
    Pattern: createComponent('Pattern'),
    Mask: createComponent('Mask'),
  };
});

jest.mock('react-native-image-picker', () => ({
  launchCamera: jest.fn().mockResolvedValue({ assets: [] }),
  launchImageLibrary: jest.fn().mockResolvedValue({ assets: [] }),
}));

jest.mock('react-native-video', () => {
  const React = require('react');
  return (props) => React.createElement('Video', props, props.children);
});

jest.mock('react-native-geolocation-service', () => ({
  __esModule: true,
  default: {
    getCurrentPosition: jest.fn(),
    watchPosition: jest.fn(() => 1),
    clearWatch: jest.fn(),
    stopObserving: jest.fn(),
  },
  getCurrentPosition: jest.fn(),
  watchPosition: jest.fn(() => 1),
  clearWatch: jest.fn(),
  stopObserving: jest.fn(),
}));

jest.mock('react-native-permissions', () => ({
  PERMISSIONS: {
    ANDROID: {
      ACCESS_FINE_LOCATION: 'android.permission.ACCESS_FINE_LOCATION',
      CAMERA: 'android.permission.CAMERA',
    },
    IOS: {
      LOCATION_WHEN_IN_USE: 'ios.permission.LOCATION_WHEN_IN_USE',
      CAMERA: 'ios.permission.CAMERA',
    },
  },
  RESULTS: {
    UNAVAILABLE: 'unavailable',
    DENIED: 'denied',
    LIMITED: 'limited',
    GRANTED: 'granted',
    BLOCKED: 'blocked',
  },
  check: jest.fn().mockResolvedValue('granted'),
  request: jest.fn().mockResolvedValue('granted'),
  openSettings: jest.fn().mockResolvedValue(undefined),
}));


