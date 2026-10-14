import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:weddingapp/config/app_config.dart';
import 'package:weddingapp/config/guest_session.dart';
import 'package:weddingapp/models/wedding_models.dart';
import 'package:weddingapp/services/api_service.dart';

/// The code screen is for a phone that has never been through it.
///
/// Before this, the four-digit code lived only in [ApiService]'s memory, so
/// every cold start threw a guest back to the login screen and asked again —
/// while the same guest on the website is asked once and remembered.

const _guest = AdminUser(name: 'Wedding Guest', role: UserRole.guest, code: '1234');

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    await GuestSession.clear();
  });

  test('a saved session survives the next launch', () async {
    await GuestSession.save(_guest, token: 'jwt-abc');

    // What `main()` does on a cold start, against the same store.
    await GuestSession.init();

    expect(GuestSession.isActive, isTrue);
    expect(GuestSession.user?.name, 'Wedding Guest');
    expect(GuestSession.user?.role, UserRole.guest);
    expect(GuestSession.token, 'jwt-abc');
  });

  test('an organiser comes back as an organiser, not a guest', () async {
    await GuestSession.save(
      const AdminUser(name: 'Rita', role: UserRole.organizer, code: '9001'),
      token: 'jwt-org',
    );
    await GuestSession.init();

    expect(GuestSession.user?.role, UserRole.organizer);
  });

  test('a session with no server token is still remembered', () async {
    // The offline path: the code was checked against the seeded codes, so
    // there is no JWT to keep — but the guest is still through the gate.
    await GuestSession.save(_guest);
    await GuestSession.init();

    expect(GuestSession.isActive, isTrue);
    expect(GuestSession.token, isNull);
  });

  test('leaving the wedding takes the guest session with it', () async {
    await GuestSession.save(_guest, token: 'jwt-abc');
    await AppConfig.setTenant('sara-bilal', name: 'Sara & Bilal');

    await AppConfig.clearTenant();

    // A pass into a wedding this phone has left is not a pass into the next.
    expect(GuestSession.isActive, isFalse);
    expect(AppConfig.hasTenant, isFalse);
  });

  test('signing out clears the session from disk, not just memory', () async {
    await GuestSession.save(_guest, token: 'jwt-abc');
    await ApiService.instance.logout();

    await GuestSession.init();
    expect(GuestSession.isActive, isFalse);
  });

  test('the reactor id is generated once and kept', () async {
    final first = await AppConfig.ensureReactorId();
    final second = await AppConfig.ensureReactorId();

    expect(first, isNotEmpty);
    expect(second, first);
  });
}
