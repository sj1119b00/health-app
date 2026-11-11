"""Executable native helper tests, no Android runtime or real account/network needed."""
from pathlib import Path
import subprocess, os, sys
root = Path(__file__).resolve().parent
main = root / 'app/src/main/java/com/lumomate/gritset'
tests = root / 'app/src/test/java/com/lumomate/gritset'
out = root / 'test-build'
out.mkdir(exist_ok=True)
classes = ['Security', 'Protocol', 'Failure', 'Client', 'Crypto', 'Transport']
commands = [[ 'javac', '-encoding', 'UTF-8', '-cp', str(out / 'json.jar'), '-d', str(out), *[str(main / ('ChatGPT' + n + '.java')) for n in classes], *map(str, tests.glob('ChatGPT*Test.java')) ]]
commands += [['java', '-cp', str(out) + os.pathsep + str(out / 'json.jar'), 'com.lumomate.gritset.ChatGPT' + n + 'Test'] for n in ['Security', 'Protocol', 'Client', 'Crypto', 'Transport']]
commands += [[sys.executable, str(root / 'test-native-wiring.py')]]
with (out / 'helper-tests.log').open('w', encoding='utf-8') as log:
    for command in commands:
        result = subprocess.run(command, text=True, capture_output=True)
        text = '$ ' + subprocess.list2cmdline(command) + '\n' + result.stdout + result.stderr + '\nexit=' + str(result.returncode) + '\n'
        print(text); log.write(text); log.flush()
        if result.returncode: sys.exit(result.returncode)
