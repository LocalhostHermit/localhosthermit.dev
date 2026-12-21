---
title: Projects
# No /projects/ list page: projects are listed on the home page. Each project still gets its own page.
build:
  render: never
# Each project page also gets a feed of that project's updates: /projects/<id>/rss.xml.
cascade:
  outputs: [html, rss]
---
