/**
 * The dynamic half of the app config. app.json stays the static source of
 * truth; this adds the one thing that must differ between a build you test
 * with and a build you ship.
 *
 * CLEARTEXT HTTP. Android has blocked plain http:// by default since Android 9
 * unless an app opts in. The driver app needs it for exactly one thing: while
 * the OCPP gateway sits on a laptop behind NAT, the Edge Functions run beside
 * it and the app reaches them at http://<the Mac>:9100. A release APK without
 * this opt-in builds fine, installs fine, and then fails every Start and Stop
 * with a network error that says nothing about cleartext — which is a very
 * expensive afternoon.
 *
 * So it is on everywhere EXCEPT production, decided by the EXPO_PUBLIC_ENV
 * that eas.json already sets per profile. The footgun cannot be carried into
 * a store build by forgetting to take it out again, because nobody has to
 * remember anything.
 */
const base = require('./app.json').expo;

module.exports = () => {
  const isProduction = process.env.EXPO_PUBLIC_ENV === 'production';

  return {
    ...base,
    plugins: [
      ...(base.plugins ?? []),
      [
        'expo-build-properties',
        {
          android: { usesCleartextTraffic: !isProduction },
        },
      ],
    ],
  };
};
