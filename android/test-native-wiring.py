"""Source wiring guards complement (not replace) Android compilation/device QA."""
from pathlib import Path
import xml.etree.ElementTree as ET
root = Path(__file__).resolve().parent
java = root / 'app/src/main/java/com/lumomate/gritset'
plugin = (java / 'ChatGPTPlugin.java').read_text(encoding='utf-8')
assert '@CapacitorPlugin(name = "ChatGPT")' in plugin
for method in ('getConnection', 'connect', 'disconnect', 'listModels', 'request', 'cancel'):
    assert '@PluginMethod public void ' + method + '(PluginCall call)' in plugin, method
assert 'registerPlugin(ChatGPTPlugin.class)' in (java / 'MainActivity.java').read_text(encoding='utf-8')
assert 'new ChatGPTSecureStore(getContext())' in plugin
assert 'BuildConfig.DEBUG' not in plugin, 'AI activation must not depend on Android debuggability'
assert plugin.count('BuildConfig.CHATGPT_ENABLED') == 2, 'client and submit must share the explicit AI configuration gate'
gradle = (root / 'app/build.gradle').read_text()
assert gradle.count('buildConfigField "boolean", "CHATGPT_ENABLED", "true"') == 2, 'default and release must explicitly enable AI'
assert 'debuggable true' not in gradle, 'release must remain non-debuggable'
assert 'client.cancel()' in plugin and 'shutdownNow()' in plugin
assert 'handleOnResume' in plugin and 'awaitForeground' in plugin and 'android.intent.category.BROWSABLE' in (root / 'app/src/main/AndroidManifest.xml').read_text(encoding='utf-8'), 'Android 16 blocks background network: exchange the code only after GritSet is back in front (return link)'
assert 'call.getString("requestId")' in plugin and 'notifyListeners("chatgptProgress", event)' in plugin, 'SSE progress events must reach JS tagged with the request id'
assert 'setReadTimeout(stream ? 240000 : 20000)' in (java / 'ChatGPTTransport.java').read_text(encoding='utf-8'), 'stream idle timeout must not undercut the JS budget (max 240 s)'
assert 'call.reject(safe)' in plugin and 'call.reject(safe,' not in plugin
assert 'call.getString("image")' in plugin, 'the meal photo must reach the native request'
manifest = ET.parse(root / 'app/src/main/AndroidManifest.xml').getroot()
app = manifest.find('application'); ns = '{http://schemas.android.com/apk/res/android}'
assert any(a.get(ns + 'name') == 'android.media.action.IMAGE_CAPTURE' for q in manifest.iter('queries') for a in q.iter('action')), 'meal "take photo": without this query Android 11+ hides the camera app and Capacitor falls back to the file picker'
assert app.get(ns + 'fullBackupContent') == '@xml/backup_rules'
assert app.get(ns + 'dataExtractionRules') == '@xml/data_extraction_rules'
for path in ('backup_rules.xml', 'data_extraction_rules.xml'):
    tree = ET.parse(root / 'app/src/main/res/xml' / path)
    assert any(e.get('domain') == 'root' and e.get('path') == '.' for e in tree.iter('exclude'))
assert 'getNoBackupFilesDir()' in (java / 'ChatGPTSecureStore.java').read_text(encoding='utf-8')
assert 'coreLibraryDesugaringEnabled true' in (root / 'app/build.gradle').read_text(encoding='utf-8'), 'java.util.Base64 on Android API 24 needs core library desugaring'
assert 'applicationIdSuffix ".coachdebug"' in (root / 'app/build.gradle').read_text(encoding='utf-8')
debug = ET.parse(root / 'app/src/debug/AndroidManifest.xml').getroot()
assert debug.find('application').get(ns + 'label') == 'GritSet AI 개발'
print('PASS: isolated debug package/label; native methods, registration, explicit release AI configuration independent of debuggability, secure-store wiring, lifecycle cancellation, sanitized bridge errors, backup exclusions')
