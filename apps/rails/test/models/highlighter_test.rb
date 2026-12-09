require "test_helper"

class HighlighterTest < ActiveSupport::TestCase
  def kinds(code, language)
    Highlighter.lines(code, language).flatten.select(&:kind).map { [ it.text, it.kind ] }
  end

  test "colours Ruby" do
    code = <<~RUBY
      def sign(partner) # the partner
        render json: { token: "x" }, status: :bad_request unless partner.ok?
        nil || 300
      end
    RUBY
    assert_equal [
      [ "def", :keyword ], [ "sign", :function ], [ "# the partner", :comment ],
      [ "json:", :literal ], [ "token:", :literal ], [ '"x"', :string ], [ "status:", :literal ],
      [ ":bad_request", :literal ], [ "unless", :keyword ],
      [ "nil", :literal ], [ "300", :number ], [ "end", :keyword ]
    ], kinds(code, :rb)
  end

  test "names a method defined without parentheses" do
    assert_equal [ [ "def", :keyword ], [ "invoice_reports", :function ], [ "end", :keyword ] ],
      kinds("def invoice_reports\nend", :rb)
  end

  test "colours JavaScript" do
    code = "const embed = await mount({ title: 'Hub', autoHeight: true }) // the iframe"
    assert_equal [
      [ "const", :keyword ], [ "await", :keyword ], [ "mount", :function ], [ "'Hub'", :string ],
      [ "true", :literal ], [ "// the iframe", :comment ]
    ], kinds(code, :js)
  end

  test "keeps every character and line" do
    code = "/* a comment\n   over two lines */\nx = 1\n\ny = \"a # not a comment\""
    lines = Highlighter.lines(code, :js)
    assert_equal code, lines.map { it.map(&:text).join }.join("\n")
    assert_equal [ [ "/* a comment", :comment ] ], lines.first.map { [ it.text, it.kind ] }
  end
end
