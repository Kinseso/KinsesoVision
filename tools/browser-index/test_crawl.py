import unittest
from crawl import GOV, OWN, allowed, parse
from protego import Protego

class IndexTest(unittest.TestCase):
    def test_scope(self):
        self.assertTrue(allowed(GOV+"/browse/driving/driving-licences",GOV))
        self.assertTrue(allowed(OWN+"/trust",OWN))
        for url in (GOV+"@fake.example/browse/driving",GOV+"/browse/../admin",GOV+"/browse/driving?token=x",GOV+"/search/all",GOV+"/browse/driving#private",OWN+"/login",OWN+"/trust/app/dashboard",OWN+"/api/v1/status"):
            self.assertFalse(allowed(url,GOV))
            self.assertFalse(allowed(url,OWN))
    def test_directives(self):
        html='<title>Driving</title><meta name="description" content="Rules"><main><a href="/browse/driving">ok</a><a rel="nofollow" href="/blocked">skip</a></main>'
        row,links=parse(html,"",GOV)
        self.assertEqual(links,[GOV+"/browse/driving"])
        self.assertEqual(row["snippet"],"Rules")
        self.assertEqual(parse(html,"nofollow",GOV)[1],[])
        for tag in ("none","noarchive","noindex","nosnippet"):
            self.assertEqual(parse(html,tag,GOV),(None,[]))
            self.assertEqual(parse(html+'<meta name="robots" content="'+tag+'">',"",GOV),(None,[]))
        self.assertFalse(Protego.parse("User-agent: *\nDisallow: /browse/*").can_fetch(GOV+"/browse/driving","KinsesoSearch"))

if __name__=="__main__":
    unittest.main()
