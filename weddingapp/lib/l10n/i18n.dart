import 'dart:convert';

import 'package:flutter/widgets.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import '../config/app_config.dart';
import 'lv_strings.dart';

/// The app's two languages. English is the source text; Latvian comes from
/// [lvStrings], keyed by that English text, the same scheme as the website's
/// `ui-lv-copy.ts`, so a sentence translated once reads the same everywhere.
const supportedLanguages = ['en', 'lv'];

const languageNames = {'en': 'English', 'lv': 'Latviešu'};

/// The chosen language, persisted on the device. Listening widgets (the root
/// [MaterialApp]) rebuild the whole tree when it changes, so every [tr] call
/// picks up the new language without a restart.
class AppLanguage extends ValueNotifier<String> {
  AppLanguage._() : super('en');

  static final AppLanguage instance = AppLanguage._();
  static const _prefsKey = 'app_language';

  /// Super admin corrections from the platform's translation console. They
  /// win over the built-in dictionary, exactly as they do on the website.
  final Map<String, String> _corrections = {};

  bool get isLatvian => value == 'lv';

  Locale get locale => Locale(value);

  Future<void> load() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final saved = prefs.getString(_prefsKey);
      if (saved != null && supportedLanguages.contains(saved)) value = saved;
    } catch (_) {
      // No saved choice (or storage unavailable): stay on English.
    }
  }

  /// Fetches the super admin corrections once the backend address is known.
  Future<void> loadCorrections() async {
    if (isLatvian) await _loadCorrections();
  }

  Future<void> set(String language) async {
    if (!supportedLanguages.contains(language) || language == value) return;
    value = language;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_prefsKey, language);
    } catch (_) {
      // The switch still applies for this session.
    }
    if (isLatvian) _loadCorrections();
  }

  bool _correctionsLoaded = false;

  Future<void> _loadCorrections() async {
    if (_correctionsLoaded) return;
    _correctionsLoaded = true;
    try {
      final base = AppConfig.apiBaseUrl;
      final response = await http
          .get(Uri.parse('$base/translation/corrections?lang=lv'))
          .timeout(const Duration(seconds: 8));
      if (response.statusCode != 200) {
        _correctionsLoaded = false;
        return;
      }
      final data = jsonDecode(response.body);
      if (data is! Map) return;
      _corrections
        ..clear()
        ..addEntries(
          data.entries
              .where((e) => e.value is String && '${e.value}'.trim().isNotEmpty)
              .map((e) => MapEntry('${e.key}'.trim(), '${e.value}')),
        );
      if (_corrections.isNotEmpty) notifyListeners();
    } catch (_) {
      _correctionsLoaded = false;
    }
  }

  String translate(String english) {
    if (!isLatvian) return english;
    final key = english.trim();
    if (key.isEmpty) return english;
    final found = _corrections[key] ?? lvStrings[key];
    if (found == null) return english;
    if (key.length == english.length) return found;
    // Keep the source's own leading/trailing spacing.
    final lead = english.substring(0, english.indexOf(key));
    final trail = english.substring(lead.length + key.length);
    return '$lead$found$trail';
  }
}

/// The UI text [english] in the chosen language.
String tr(String english) => AppLanguage.instance.translate(english);

/// [tr] for text with values in it: `trArgs('Hi {0}', [name])`. The template
/// (with `{0}`, `{1}`…) is the dictionary key, so the Latvian sentence can
/// put the values wherever its grammar needs them.
String trArgs(String template, List<Object?> args) {
  var out = tr(template);
  for (var i = 0; i < args.length; i++) {
    out = out.replaceAll('{$i}', '${args[i] ?? ''}');
  }
  return out;
}

/// Marks every element under [context] for rebuild, keeping all state
/// (navigation stack, form input, scroll position) while text re-translates.
void rebuildAllChildren(BuildContext context) {
  void rebuild(Element element) {
    element.markNeedsBuild();
    element.visitChildren(rebuild);
  }

  (context as Element).visitChildren(rebuild);
}

/// The singular or plural word for [count], translated. Latvian takes the
/// singular after any number ending in 1 except 11 (21 diena, 11 dienas).
String trPlural(num count, String singular, String plural) {
  final n = count.abs();
  final useSingular = AppLanguage.instance.isLatvian
      ? (n % 10 == 1 && n % 100 != 11)
      : n == 1;
  return tr(useSingular ? singular : plural);
}
