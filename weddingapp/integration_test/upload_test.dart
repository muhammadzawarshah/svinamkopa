// Uploads a real photo and a real video through the Upload Memories screen,
// on a device or simulator, against the API in API_BASE_URL. Only the system
// photo picker is replaced: it hands back the files named by PHOTO_PATH and
// VIDEO_PATH instead of opening the library.
//
//   flutter test integration_test/upload_test.dart -d <device> \
//     --dart-define=API_BASE_URL=http://localhost:4000/api \
//     --dart-define=PHOTO_PATH=/abs/photo.jpg --dart-define=VIDEO_PATH=/abs/video.mp4 \
//     --dart-define=TENANT=aija-abhi

import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:image_picker_platform_interface/image_picker_platform_interface.dart';
import 'package:integration_test/integration_test.dart';
import 'package:path_provider/path_provider.dart';
import 'package:weddingapp/config/app_config.dart';
import 'package:weddingapp/screens/upload_memories_screen.dart';
import 'package:weddingapp/theme/wedding_theme.dart';

const _photo = String.fromEnvironment('PHOTO_PATH');
const _video = String.fromEnvironment('VIDEO_PATH');
const _tenant = String.fromEnvironment('TENANT');

class _FakePicker extends ImagePickerPlatform {
  _FakePicker(this.photo, this.video);
  final String photo;
  final String video;

  @override
  Future<XFile?> getImageFromSource({
    required ImageSource source,
    ImagePickerOptions options = const ImagePickerOptions(),
  }) async => XFile(photo);

  @override
  Future<XFile?> getVideo({
    required ImageSource source,
    CameraDevice preferredCameraDevice = CameraDevice.rear,
    Duration? maxDuration,
  }) async => XFile(video);
}

/// Copies a host file into the app's own temp folder, as the real picker does.
Future<String> _intoApp(String source) async {
  final dir = await getTemporaryDirectory();
  final target = File('${dir.path}/${source.split('/').last}');
  await File(source).copy(target.path);
  return target.path;
}

Future<void> _upload(WidgetTester tester, {required bool video}) async {
  await tester.pumpWidget(const MaterialApp(home: UploadMemoriesScreen()));
  await tester.pumpAndSettle();

  if (video) {
    await tester.tap(find.text('Photo').first);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Video').last);
    await tester.pumpAndSettle();
  }
  await tester.enterText(find.widgetWithText(TextField, 'Your name'), 'Simulator Tester');
  await tester.enterText(
    find.widgetWithText(TextField, 'Caption'),
    video ? 'iPhone video upload test' : 'iPhone photo upload test',
  );
  final pick = find.textContaining('Tap to choose a');
  await tester.ensureVisible(pick);
  await tester.tap(pick);
  await tester.pumpAndSettle();

  final submit = find.text('Upload memory');
  await tester.ensureVisible(submit);
  await tester.tap(submit);
  // Real network: wait for the upload to finish rather than for frames.
  for (var i = 0; i < 120; i++) {
    await tester.pump(const Duration(milliseconds: 500));
    if (find.text('Uploading...').evaluate().isEmpty) break;
  }
  await tester.pumpAndSettle(const Duration(seconds: 1));

  final sent = find.text('Memory uploaded! It is now visible in the gallery and memories feed. 🎉');
  if (sent.evaluate().isEmpty) {
    final texts = tester.widgetList<Text>(find.byType(Text)).map((t) => t.data).whereType<String>();
    fail('No success message. Visible text: ${texts.join(' | ')}');
  }
  final color = tester.widget<Text>(sent).style?.color;
  expect(color, WeddingColors.green, reason: 'A successful upload must use the success colour');
  debugPrint('UPLOAD_OK ${video ? 'video' : 'photo'} message colour=$color');
}

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  setUpAll(() async {
    if (_photo.isEmpty || _video.isEmpty) {
      throw StateError('PHOTO_PATH and VIDEO_PATH must point to real media files.');
    }
    await AppConfig.init();
    const api = String.fromEnvironment('API_BASE_URL');
    if (api.isNotEmpty) await AppConfig.setApiBaseUrl(api);
    if (_tenant.isNotEmpty) await AppConfig.setTenant(_tenant, features: const ['website', 'memories']);
    ImagePickerPlatform.instance = _FakePicker(await _intoApp(_photo), await _intoApp(_video));
  });

  testWidgets('a guest uploads a photo', (tester) => _upload(tester, video: false));
  testWidgets('a guest uploads a video', (tester) => _upload(tester, video: true));
}
