---
title: '{{ replace .File.ContentBaseName "-" " " | title }}'
date: {{ .Date }}
draft: true
# blog, or a project id from hugo.toml (params.projects). The build stops without one.
category:
# The exact text to share on each platform; the post's link is added to it. Leave a platform out
# to not share there. Limits: bluesky 300 characters, x 255 (280 minus the link).
# social:
#   bluesky: ""
#   x: ""
---
