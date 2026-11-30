# Workspace feedback (archived)

Original user notes; not all requests were implemented.



## 02

- remove hte two commands for opening panels. lets keep only open which ones it in popup. you can then drag the popup topbar to dock it as panel. if clicked away it dissapears.
- lets add three dots menu on the top right of panel groups that gives options - such as maximise, close, open panel, etc
- lets remove the changing background of the panels when active. in general something being active/inactive can be indicated by the outline. so we use this as a consistent approach.
- why are some buttons bright blue? it's quite distracting. lets be consistent in the language. standardise the ui as much as possible and be consistent. and actually lets not use outline for anything else. (division lines can stay the are ok). so for example for the active tab we use slightly different bg color instead of outline. apply the same logic in othe places where we have outlines and want to remvoe them. (outlines are selection/active indication, that's the rule)
- the view edor properties should be in hte inspector. then the view edtor is allows to add annotations, edit views etc and thigns like that. similar logic to the page editor, with the toolbr on top. it would be different from the viewer since oyu will be able to save things and edit things. in fact i am thinking the View editor can become a more of a general graphics editor with time, initially focused on creating views and annotations and things like that but slowly can add more tools. the viewer will be more model focused and while the view editor mroe graphic focused. - lets plan and define this properly
- for the names of the viewer, view editor and page editor, i would call them instead: Model editor, View editor, Page editor
-  the Editor is text editor basically no?
-  also i think changes should be auto-saved in general: when editing text, pages, properties, etc. so we dont need to click save all the time. also this would allow use to get rid of the open items tabs in the text edtor, has one open item at a time.
-  add abbility to reorder panel tabs in a group by dragging/dropping
-  lets add dark mode - this can just invert the white mode colors so we maintain only one set of colors. in general all the theme settings should fit in a theme css.
-  lets remove rebuild with dependencies - basically rebuild = rebuild with depencies by default.
-  les also add a command build all or something like that
-  lets add icons infront of the commands - they should be consistent and match the button icons
-  remove the editor and inspector buttons from the top bar
-  lets change the custom icon for a lucide icon (maybe the pencil-ruler?) in a rounded box - similar style to this one: https://github.com/teodor-andonov/261116-2133_sourcebook-7-pwa/edit/main/src/web/public/sourcebook.svg
