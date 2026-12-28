[(string) (template_string) (foreign_fence) (line_comment) (block_comment)] @leaf

(source_file (_) @allow_blank_line_before)

(assignment "=" @prepend_space @append_space)

; ---- keep verbatim ----
[(string) (char) (template_string) (foreign_fence)
 (line_comment) (block_comment)] @leaf

; ---- lines and comments ----
(source_file (_) @prepend_input_softline @allow_blank_line_before)
(block (_) @prepend_input_softline @allow_blank_line_before)
(do_expression (_) @prepend_input_softline @allow_blank_line_before)
(interface_body (_) @prepend_input_softline @allow_blank_line_before)
(instance_body (_) @prepend_input_softline @allow_blank_line_before)
(where_arm) @prepend_spaced_softline
[(line_comment) (block_comment)] @prepend_input_softline
(line_comment) @append_hardline
(block_comment) @append_input_softline

; ---- keywords ----
["import" "type" "alias" "interface" "instance" "derive" "export"
 "extern" "return" "if" "where" "do" "#iftarget" "#elseif" "while"] @append_space
["from" "else"] @prepend_space @append_space

; ---- operators ----
["=" ":=" "<-" "::"] @prepend_space @append_space
"=>" @prepend_space @append_space @append_input_softline
(binary_expression operator: _ @prepend_input_softline @append_space)
(function_type "->" @prepend_input_softline @append_space)
(type_declaration "|" @prepend_input_softline @append_space)
(ternary_expression ["?" ":"] @prepend_space @append_space)
(field ":" @append_space)
(field_pattern ":" @append_space)
"," @append_spaced_softline
(access "." @prepend_empty_softline)
(typeof_expression "typeof" @append_space)

; indent where-arm bodies (blocks are left out, they indent themselves)
(where_arm
  body: [
    (abstraction) (application) (if_expression) (ternary_expression)
    (where_expression) (do_expression) (binary_expression)
    (unary_expression) (access) (access_shorthand) (record) (list) (tuple)
    (template_string) (string) (char) (number) (boolean) (identifier)
    (type_identifier) (placeholder) (parenthesized_expression)
    (extern_expression) (foreign_fence) (annotated_expression)
  ] @prepend_indent_start @append_indent_end)

; ---- space-separated arguments ----
(type_application argument: _ @prepend_space)
(type_parameters parameter: _ @prepend_space)
(instance_declaration argument: _ @prepend_space)
(derive_declaration argument: _ @prepend_space)
(derive_declaration "{" @prepend_space @append_space)
(derive_declaration "}" @prepend_space)
(type_declaration name: _ @prepend_space)
(alias_declaration name: _ @prepend_space)
[(interface_body) (instance_body)] @prepend_space
(explicit_where ")" @append_space)
(if_expression ")" @append_space)

; ---- braces ----
(block "{" @append_spaced_softline @append_indent_start
       "}" @prepend_spaced_softline @prepend_indent_end)
(record "{" @append_spaced_softline @append_indent_start
        "}" @prepend_spaced_softline @prepend_indent_end)
(record_type "{" @append_spaced_softline @append_indent_start
             "}" @prepend_spaced_softline @prepend_indent_end)
(record_pattern "{" @append_spaced_softline @append_indent_start
                "}" @prepend_spaced_softline @prepend_indent_end)
(import_list "{" @append_spaced_softline @append_indent_start
             "}" @prepend_spaced_softline @prepend_indent_end)

(interface_body "{" @append_hardline @append_indent_start
                "}" @prepend_hardline @prepend_indent_end @append_hardline)
(instance_body "{" @append_hardline @append_indent_start
               "}" @prepend_hardline @prepend_indent_end @append_hardline)

(do_expression "{" @append_hardline @append_indent_start
               "}" @prepend_hardline @prepend_indent_end)
(implicit_where "{" @append_hardline @append_indent_start
                "}" @prepend_hardline @prepend_indent_end)
(explicit_where "{" @append_hardline @append_indent_start
                "}" @prepend_hardline @prepend_indent_end)
(record "{" @append_antispace . "}")

; ---- brackets and parentheses ----
(application "(" @append_empty_softline @append_indent_start
             ")" @prepend_empty_softline @prepend_indent_end)
(list "[" @append_empty_softline @append_indent_start
      "]" @prepend_empty_softline @prepend_indent_end)
(tuple "#[" @append_empty_softline @append_indent_start
       "]" @prepend_empty_softline @prepend_indent_end)

; ---- dictionary literals ----
(dictionary "{{" @append_spaced_softline @append_indent_start)
(dictionary "}" @prepend_spaced_softline @prepend_indent_end . "}")
(dictionary "{{" @append_antispace . "}")
(dictionary_item ":" @append_space)


; ---- while ----
(while_expression ")" @append_space)

(access "?." @prepend_empty_softline)

; ---- jsx ----
(jsx_text) @leaf
(jsx_attribute) @prepend_spaced_softline
(jsx_element "/" @prepend_space)

