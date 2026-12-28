import os,unittest,json,tempfile,pathlib,shutil,io
from unittest.mock import patch
import audit
class V4(unittest.TestCase):
 def setUp(self):
  self.pin=json.loads(pathlib.Path(audit.__file__).with_name('baseline.json').read_text())
  self.root=pathlib.Path('dist')
 def test_package(self):
  self.assertEqual(audit.audit(self.root,self.pin),self.pin['bytes'])
 def test_wrong_hash(self):
  self.pin['files']['perfil.js']='0'*64
  with self.assertRaisesRegex(ValueError,'sha256'):audit.audit(self.root,self.pin)
 def test_missing(self):
  with tempfile.TemporaryDirectory() as d:
   with self.assertRaisesRegex(ValueError,'file'):audit.audit(pathlib.Path(d),self.pin)
 def test_truncation_recovery(self):
  class Bad(io.BytesIO):status=200
  def bad(url,timeout):
   r=Bad(b'cut');r.url=url;return r
  with self.assertRaisesRegex(ValueError,'cdn'):audit.audit(self.root,self.pin,True,bad)
  self.assertEqual(audit.audit(self.root,self.pin),self.pin['bytes'])
 def test_inventory(self):
  self.pin['files'].pop('motor.bin')
  with self.assertRaisesRegex(ValueError,'inventory'):audit.audit(self.root,self.pin)
 def test_new_inventory(self):
  if 'identidade-aba.js' in self.pin['files']:
   for item in ('identidade-aba.js','radio-jatinho.js'):
    saved=self.pin['files'].pop(item)
    with self.assertRaisesRegex(ValueError,'inventory'):audit.audit(self.root,self.pin)
    self.pin['files'][item]='0'*64
    with self.assertRaisesRegex(ValueError,'shell_ref'):audit.audit(self.root,self.pin)
    self.pin['files'][item]=saved
  self.pin['files']['unauthorized.js']='0'*64
  with self.assertRaisesRegex(ValueError,'inventory'):audit.audit(self.root,self.pin)
 def test_events(self):
  with patch.object(audit,'audit',return_value=1) as fn, patch('builtins.print'):
   for event in ['push','pull_request','workflow_run','schedule','workflow_dispatch']:
    with patch.dict(os.environ,GITHUB_EVENT_NAME=event,DEPLOY_SHA='a',GITHUB_SHA='a',DEPLOY_RESULT='success'):
     audit.run()
     self.assertEqual(fn.call_args.args[2],event not in ['push','pull_request'])
 def test_stale_deploy(self):
  with patch.dict(os.environ,GITHUB_EVENT_NAME='workflow_run',DEPLOY_SHA='a',GITHUB_SHA='b',DEPLOY_RESULT='success'):
   with self.assertRaisesRegex(ValueError,'stale'):audit.run()
 def test_failure(self):
  with patch.dict(os.environ,GITHUB_EVENT_NAME='workflow_run',DEPLOY_RESULT='failure'):
   with self.assertRaisesRegex(ValueError,'deploy'):audit.run()
if __name__=='__main__':unittest.main()
