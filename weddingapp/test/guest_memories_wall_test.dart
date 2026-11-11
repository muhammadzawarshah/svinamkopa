import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:weddingapp/config/app_config.dart';
import 'package:weddingapp/widgets/guest_memories_wall.dart';

void main() {
  testWidgets('refreshing the wall after an upload does not throw', (tester) async {
    SharedPreferences.setMockInitialValues({});
    await AppConfig.init();
    await tester.pumpWidget(
      const MaterialApp(home: GuestMemoriesWall(refreshToken: 0)),
    );
    expect(tester.takeException(), isNull);

    await tester.pumpWidget(
      const MaterialApp(home: GuestMemoriesWall(refreshToken: 1)),
    );
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox.shrink());
  });
}
