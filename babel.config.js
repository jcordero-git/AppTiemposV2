module.exports = function (api) {
  const isProd = api.env("production");
  const plugins = [];

  if (isProd) {
    plugins.push(["transform-remove-console", { exclude: ["error", "warn"] }]);
    plugins.push("react-native-paper/babel");
  }

  plugins.push("react-native-reanimated/plugin"); // debe ir al final de la lista

  return {
    presets: ["babel-preset-expo"],
    plugins,
  };
};
