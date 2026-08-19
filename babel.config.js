module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      // react-native-reanimated v4 splits its Babel transform out into
      // react-native-worklets; it must be listed last.
      'react-native-worklets/plugin',
    ],
  };
};
