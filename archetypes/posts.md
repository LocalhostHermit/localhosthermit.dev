---
title: '{{ replace .File.ContentBaseName "-" " " | title }}'
date: {{ .Date }}
draft: true
# One or more of: blog, and the project ids in hugo.toml (params.projects), e.g. [blog, crdesk].
# The build stops without one.
categories: []
# The exact text to share on each platform; the post's link is added to it. Leave a platform out
# to not share there. Limits: bluesky 300 characters, x 255 (280 minus the link).
# social:
#   bluesky: ""
#   x: ""
---
