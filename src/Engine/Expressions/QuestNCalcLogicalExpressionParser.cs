// Based on https://github.com/ncalc/ncalc/blob/master/src/NCalc.Core/Parser/LogicalExpressionParser.cs

using ExtendedNumerics;
using NCalc;
using NCalc.Exceptions;
using Parlot;
using Parlot.Fluent;
using Identifier = NCalc.Identifier;

namespace QuestViva.Engine.Expressions;

/// <summary>
///     Class responsible for parsing strings into <see cref="LogicalExpression" /> objects.
/// </summary>
public static class QuestNCalcLogicalExpressionParser
{
    private const string InvalidTokenMessage = "Invalid token in expression";
    private static readonly Parser<LogicalExpression> Parser;

    private static readonly ValueExpression True = new(true);
    private static readonly ValueExpression False = new(false);

    static QuestNCalcLogicalExpressionParser()
    {
        /*
         * Grammar:
         * expression     => ternary ( ( "-" | "+" ) ternary )* ;
         * ternary        => logical ( "?" logical ":" logical)?
         * logical        => or ( "xor" or )* ;
         * or             => and ( ( "or" | "|" ) and )* ;
         * and            => not ( ( "and" | "&" ) not )* ;
         * not            => ( "not" | "!" ) not | equality ;
         * equality       => relational ( ( "=" | "!=" | ... ) relational )* ;
         * relational     => shift ( ( ">=" | ">" | ... ) shift )* ;
         * shift          => additive ( ( "<<" | ">>" ) additive )* ;
         * additive       => multiplicative ( ( "-" | "+" ) multiplicative )* ;
         * multiplicative => exponential ( "/" | "*" | "%") exponential )* ;
         * exponential    => postfix ( "^" postfix )* ;
         * postfix        => primary ( "[" expression "]" | "." identifier "(" arguments ")" )* ;
         * unary          => ( "-" | "not" | "!" ) primary
         *
         * primary        => NUMBER
         *                  | STRING
         *                  | "true"
         *                  | "false"
         *                  | ("[" | "{") anything ("]" | "}")
         *                  | function
         *                  | list
         *                  | "(" expression ")" ;
         *
         * function       => Identifier "(" arguments ")"
         * arguments      => expression ( ("," | ";") expression )*
         */
        // The Deferred helper creates a parser that can be referenced by others before it is defined
        var expression = Deferred<LogicalExpression>();

        var exponentNumberPart =
            Literals.Text("e", true).SkipAnd(Literals.Integer())
                .ThenElse<long?>(x => x, null);

        // [integral_value]['.'decimal_value}]['e'exponent_value]
        var number =
            SkipWhiteSpace(OneOf(
                    Literals.Char('.')
                        .SkipAnd(ZeroOrMany(Literals.Char('0')).ThenElse(x => x.Count, 0)
                            .And(ZeroOrOneOrDefault(Literals.Integer(NumberOptions.None)).Then<long?>(x => x))
                            .Then(x =>
                            {
                                if (x is {Item1: 0, Item2: 0})
                                {
                                    throw new NCalcParserException(InvalidTokenMessage);
                                }

                                return (x.Item1, x.Item2);
                            }))
                        .And(exponentNumberPart)
                        .Then(x => (0L, x.Item1.Item1, x.Item1.Item2, x.Item2)),
                    Literals.Integer()
                        .And(Literals.Char('.')
                            .SkipAnd(ZeroOrMany(Literals.Char('0')).ThenElse(x => x.Count, 0))
                            .And(ZeroOrOneOrDefault(Literals.Integer(NumberOptions.None)))
                            .ThenElse<(int, long?)>(x => (x.Item1, x.Item2), (0, null)))
                        .And(exponentNumberPart)
                        .Then(x => (x.Item1, x.Item2.Item1, x.Item2.Item2, x.Item3))
                ))
                .Then<LogicalExpression>((ctx, x) =>
                {
                    var integralValue = x.Item1;
                    var zeroCount = x.Item2;
                    var decimalPart = x.Item3;
                    var exponentPart = x.Item4;

                    double result = integralValue;

                    // decimal part?
                    if (decimalPart != null && decimalPart.Value != 0)
                    {
                        var digits = Math.Floor(Math.Log10(decimalPart.Value) + 1) + zeroCount;
                        result += decimalPart.Value / Math.Pow(10, digits);
                    }

                    // exponent part?
                    if (exponentPart != null)
                    {
                        var left = BigDecimal.Parse(result);
                        var right = BigDecimal.Pow(10, exponentPart.Value);

                        var res = BigDecimal.Multiply(left, right);

                        if (res > double.MaxValue)
                        {
                            result = double.PositiveInfinity;
                        }
                        else if (res < double.MinValue)
                        {
                            result = double.NegativeInfinity;
                        }
                        else
                        {
                            result = (double) res;
                        }
                    }

                    if (decimalPart != null || exponentPart != null)
                    {
                        return new ValueExpression(result);
                    }

                    return new ValueExpression((long) result);
                });

        var comma = Terms.Char(',');
        var divided = Terms.Text("/");
        var times = Terms.Text("*");
        var modulo = Terms.Text("%");
        var minus = Terms.Text("-");
        var plus = Terms.Text("+");

        var equal = OneOf(Terms.Text("=="), Terms.Text("="));
        var notEqual = OneOf(Terms.Text("<>"), Terms.Text("!="));
        var @in = Terms.Text("in", true);
        var notIn = Terms.Text("not in", true);

        var greater = Terms.Text(">");
        var greaterOrEqual = Terms.Text(">=");
        var lesser = Terms.Text("<");
        var lesserOrEqual = Terms.Text("<=");

        var leftShift = Terms.Text("<<");
        var rightShift = Terms.Text(">>");

        var exponent = Terms.Text("^"); // FLEE's exponentiation operator
        var openParen = Terms.Char('(');
        var closeParen = Terms.Char(')');
        var dot = Terms.Char('.');
        var openBrace = Terms.Char('[');
        var closeBrace = Terms.Char(']');
        var openCurlyBrace = Terms.Char('{');
        var closeCurlyBrace = Terms.Char('}');
        var questionMark = Terms.Char('?');
        var colon = Terms.Char(':');
        var semicolon = Terms.Char(';');

        // extraStart/extraPart extend the default ASCII-only identifier to include Unicode letters,
        // so that object names like "sérgio" or "fósforo" (used in non-English Quest games) are valid.
        var identifier = Terms.Identifier(extraStart: char.IsLetter, extraPart: char.IsLetterOrDigit);

        var not = OneOf(
            Terms.Text("NOT", true).AndSkip(OneOf(Literals.WhiteSpace().Or(Not(AnyCharBefore(openParen))))),
            Terms.Text("!"));
        var and = OneOf(Terms.Text("AND", true), Terms.Text("&&"));
        var or = OneOf(Terms.Text("OR", true), Terms.Text("||"));
        var xor = Terms.Text("XOR", true);

        var bitwiseAnd = Terms.Text("&");
        var bitwiseOr = Terms.Text("|");
        var bitwiseNot = Terms.Text("~");

        // "(" expression ")"
        var groupExpression = Between(openParen, expression, closeParen);

        var braceIdentifier = openBrace
            .SkipAnd(AnyCharBefore(closeBrace, consumeDelimiter: true, failOnEof: true).ElseError("Brace not closed."));

        var curlyBraceIdentifier =
            openCurlyBrace.SkipAnd(AnyCharBefore(closeCurlyBrace, consumeDelimiter: true, failOnEof: true)
                .ElseError("Brace not closed."));

        // ("[" | "{") identifier ("]" | "}")
        var identifierExpression = OneOf(
                braceIdentifier,
                curlyBraceIdentifier,
                identifier)
            .Then<LogicalExpression>(x => new Identifier(x.ToString()!));

        // list => "(" (expression ("," expression)*)? ")"
        var populatedList =
            Between(openParen, Separated(comma.Or(semicolon), expression),
                    closeParen.ElseError("Parenthesis not closed."))
                .Then<LogicalExpression>(values => new LogicalExpressionList(values.ToList()));

        var emptyList = openParen.AndSkip(closeParen).Then<LogicalExpression>(_ => new LogicalExpressionList());

        var list = OneOf(emptyList, populatedList);

        var function = identifier
            .And(list)
            .Then<LogicalExpression>(x =>
                new Function(new Identifier(x.Item1.ToString()!), (LogicalExpressionList) x.Item2));

        // Require a word boundary after "true"/"false" so they aren't matched as a prefix of a
        // longer identifier (e.g. "Truecoat", "false1") - Parlot's OneOf tries alternatives in
        // order and returns on the first partial match, so without this, "Truecoat" would match
        // booleanTrue against "True" and leave "coat" dangling, causing a parse error further on.
        var identifierContinuation = Literals.Pattern(c => char.IsLetterOrDigit(c) || c == '_');

        var booleanTrue = Terms.Text("true", true).AndSkip(Not(identifierContinuation))
            .Then<LogicalExpression>(True);
        var booleanFalse = Terms.Text("false", true).AndSkip(Not(identifierContinuation))
            .Then<LogicalExpression>(False);

        // A FLEE character literal, such as '/'. NCalc takes text of any length in single quotes, but
        // nothing else that reads a script does (Utility.ObscureStrings and so on), so a space, a
        // bracket or a "//" in it would be read as code: 'bowler hat' became "bowler___SPACE___hat".
        // Longer text was an error in Quest 5, and is one here, rather than sometimes working.
        var singleQuotesStringValue =
            Terms.String(StringLiteralQuotes.Single)
                .Then<LogicalExpression>(value =>
                {
                    var text = value.ToString()!;
                    if (text.Length != 1)
                    {
                        throw new NCalcParserException(
                            $"Text must be in double quotes, not single quotes: '{Utility.ResolveElementName(text)}'");
                    }

                    return new ValueExpression(text);
                });

        var doubleQuotesStringValue =
            Terms
                .String(StringLiteralQuotes.Double)
                .Then<LogicalExpression>(value => new ValueExpression(value.ToString()!));

        var stringValue = OneOf(singleQuotesStringValue, doubleQuotesStringValue);

        var charIsNumber = Literals.Pattern(char.IsNumber);

        var dateDefinition = charIsNumber
            .AndSkip(divided)
            .And(charIsNumber)
            .AndSkip(divided)
            .And(charIsNumber);

        // date => number/number/number
        var date = dateDefinition.Then<LogicalExpression>(date =>
        {
            if (DateTime.TryParse($"{date.Item1}/{date.Item2}/{date.Item3}", out var result))
            {
                return new ValueExpression(result);
            }

            throw new FormatException("Invalid DateTime format.");
        });

        // time => number:number:number
        var timeDefinition = charIsNumber
            .AndSkip(colon)
            .And(charIsNumber)
            .AndSkip(colon)
            .And(charIsNumber);

        var time = timeDefinition.Then<LogicalExpression>(time =>
        {
            if (TimeSpan.TryParse($"{time.Item1}:{time.Item2}:{time.Item3}", out var result))
            {
                return new ValueExpression(result);
            }

            throw new FormatException("Invalid TimeSpan format.");
        });

        // dateAndTime => number/number/number number:number:number
        var dateAndTime = dateDefinition.AndSkip(Literals.WhiteSpace()).And(timeDefinition)
            .Then<LogicalExpression>(dateTime =>
            {
                if (DateTime.TryParse(
                        $"{dateTime.Item1}/{dateTime.Item2}/{dateTime.Item3} {dateTime.Item4.Item1}:{dateTime.Item4.Item2}:{dateTime.Item4.Item3}",
                        out var result))
                {
                    return new ValueExpression(result);
                }

                throw new FormatException("Invalid DateTime format.");
            });

        // datetime => '#' dateAndTime | date | time  '#';
        var dateTime = Terms
            .Char('#')
            .SkipAnd(OneOf(dateAndTime, date, time))
            .AndSkip(Literals.Char('#'));

        var decimalNumber = Terms.Number<decimal>()
            .Then<LogicalExpression>(d => new ValueExpression(d));
        var doubleNumber = Terms.Number<double>(NumberOptions.Float)
            .Then<LogicalExpression>(d => new ValueExpression(d));

        var decimalOrDoubleNumber = OneOf(decimalNumber, doubleNumber);

        var eightHexSequence = Terms
            .Pattern(Character.IsHexDigit, 8, 8);

        var fourHexSequence = Terms
            .Pattern(Character.IsHexDigit, 4, 4);

        var twelveHexSequence = Terms
            .Pattern(Character.IsHexDigit, 12, 12);

        var thirtyTwoHexSequence = Terms
            .Pattern(Character.IsHexDigit, 32, 32);

        var guidWithHyphens = eightHexSequence
            .AndSkip(minus)
            .And(fourHexSequence)
            .AndSkip(minus)
            .And(fourHexSequence)
            .AndSkip(minus)
            .And(fourHexSequence)
            .AndSkip(minus)
            .And(twelveHexSequence)
            .Then<LogicalExpression>(g =>
                new ValueExpression(Guid.Parse(g.Item1.ToString() + g.Item2 + g.Item3 + g.Item4 + g.Item5)));

        var guidWithoutHyphens = thirtyTwoHexSequence
            .AndSkip(Not(decimalOrDoubleNumber))
            .Then<LogicalExpression>(g => new ValueExpression(Guid.Parse(g.ToString()!)));

        var guid = OneOf(guidWithHyphens, guidWithoutHyphens);

        // FLEE hex integer literal: 0x[0-9a-fA-F]+ with optional u/l suffix (suffix ignored for type)
        var hexLiteralSuffix = Literals.Pattern(c => c is 'u' or 'U' or 'l' or 'L', 1, 2);
        var hexLiteral = Terms.Text("0x", true)
            .SkipAnd(Literals.Pattern(Character.IsHexDigit, 1))
            .AndSkip(ZeroOrOne(hexLiteralSuffix))
            .Then<LogicalExpression>(hexSpan =>
            {
                var value = Convert.ToUInt64(hexSpan.ToString(), 16);
                if (value <= int.MaxValue) return new ValueExpression((int)value);
                if (value <= long.MaxValue) return new ValueExpression((long)value);
                return new ValueExpression(unchecked((long)value));
            });

        // FLEE numeric type suffix (u, l, ul, lu, f, d, m) — consumed and ignored; type is
        // determined by the number format, not the suffix.
        var numericLiteralSuffix = Literals.Pattern(
            c => c is 'u' or 'U' or 'l' or 'L' or 'f' or 'F' or 'd' or 'D' or 'm' or 'M', 1, 2);
        var numberWithOptionalSuffix = number.AndSkip(ZeroOrOne(numericLiteralSuffix));

        // primary => GUID | NUMBER | identifier| DateTime | string | function | boolean | groupExpression | list ;
        var primary = OneOf(
            guid,
            hexLiteral,
            numberWithOptionalSuffix,
            decimalOrDoubleNumber,
            booleanTrue,
            booleanFalse,
            dateTime,
            stringValue,
            function,
            groupExpression,
            identifierExpression,
            list);

        // postfix => primary ( "[" expression "]" | "." identifier "(" args ")" | "." identifier )* ;
        // Handles Quest's list/dictionary subscript syntax: list[0], dict[key], func()[0],
        // instance method call syntax: str.StartsWith("x"), func().Method(args), and
        // property access on a function return value: ObjectListItem(list, i).parent
        var subscriptSuffix = openBrace.SkipAnd(expression).AndSkip(closeBrace)
            .Then<Func<LogicalExpression, LogicalExpression>>(index =>
                receiver => new Function(new Identifier("__Quest_Index__"),
                    new LogicalExpressionList([receiver, index])));

        var methodCallSuffix = dot.SkipAnd(identifier).And(list)
            .Then<Func<LogicalExpression, LogicalExpression>>(x =>
            {
                var methodName = x.Item1.ToString()!;
                var args = (LogicalExpressionList)x.Item2;
                return receiver => new Function(new Identifier("__Quest_MethodCall__"),
                    new LogicalExpressionList([receiver, new ValueExpression(methodName), ..args]));
            });

        // Must come after methodCallSuffix in OneOf so that ".method(args)" is not mistakenly
        // consumed as just a property access.
        var propertyAccessSuffix = dot.SkipAnd(identifier)
            .Then<Func<LogicalExpression, LogicalExpression>>(propName =>
            {
                var propertyName = propName.ToString()!;
                return receiver => new Function(new Identifier("__Quest_PropertyAccess__"),
                    new LogicalExpressionList([receiver, new ValueExpression(propertyName)]));
            });

        var postfix = primary.And(ZeroOrMany(OneOf(subscriptSuffix, methodCallSuffix, propertyAccessSuffix)))
            .Then<LogicalExpression>(x =>
            {
                var result = x.Item1;
                foreach (var transform in x.Item2)
                {
                    result = transform(result);
                }
                return result;
            });

        // Deferred so exponential can reference unary (its right operand) before unary is defined.
        var unary = Deferred<LogicalExpression>();

        // exponential => unary ( "^" unary )* ;
        // Right operand is unary (not postfix) so that e.g. "e ^ -x" parses correctly.
        var exponential = postfix.And(ZeroOrMany(exponent.And(unary)))
            .Then(static x =>
            {
                LogicalExpression result = null!;

                if (x.Item2.Count == 0)
                {
                    result = x.Item1;
                }
                else if (x.Item2.Count == 1)
                {
                    result = new BinaryExpression(BinaryExpressionType.Exponentiation, x.Item1, x.Item2[0].Item2);
                }
                else
                {
                    for (var i = x.Item2.Count - 1; i > 0; i--)
                    {
                        result = new BinaryExpression(BinaryExpressionType.Exponentiation, x.Item2[i - 1].Item2,
                            x.Item2[i].Item2);
                    }

                    result = new BinaryExpression(BinaryExpressionType.Exponentiation, x.Item1, result);
                }

                return result;
            });

        // ( "-" | "~" ) unary | exponential;
        // This is where Quest's parser differs from the NCalc default, as we handle "not" further down.
        // "~" is a function because NCalc's BitwiseNot returns UInt64, and it raises no event for a
        // unary operator that would let NcalcExpressionEvaluator evaluate it instead.
        unary.Parser = exponential.Unary(
            (minus, value => new UnaryExpression(UnaryExpressionType.Negate, value)),
            (bitwiseNot, value => new Function(new Identifier("__Quest_BitwiseNot__"),
                new LogicalExpressionList([value])))
        );

        // multiplicative => unary ( ( "/" | "*" | "%" ) unary )* ;
        var multiplicative = unary.LeftAssociative(
            (divided, static (a, b) => new BinaryExpression(BinaryExpressionType.Div, a, b)),
            (times, static (a, b) => new BinaryExpression(BinaryExpressionType.Times, a, b)),
            (modulo, static (a, b) => new BinaryExpression(BinaryExpressionType.Modulo, a, b))
        );

        // additive => multiplicative ( ( "-" | "+" ) multiplicative )* ;
        var additive = multiplicative.LeftAssociative(
            (plus, static (a, b) => new BinaryExpression(BinaryExpressionType.Plus, a, b)),
            (minus, static (a, b) => new BinaryExpression(BinaryExpressionType.Minus, a, b))
        );

        // shift => additive ( ( "<<" | ">>" ) additive )* ;
        var shift = additive.LeftAssociative(
            (leftShift, static (a, b) => new BinaryExpression(BinaryExpressionType.LeftShift, a, b)),
            (rightShift, static (a, b) => new BinaryExpression(BinaryExpressionType.RightShift, a, b))
        );

        // relational => shift ( ( ">=" | "<=" | "<" | ">" | "in" | "not in" ) shift )* ;
        var relational = shift.And(ZeroOrMany(OneOf(
                    greaterOrEqual.Then(BinaryExpressionType.GreaterOrEqual),
                    lesserOrEqual.Then(BinaryExpressionType.LesserOrEqual),
                    lesser.Then(BinaryExpressionType.Lesser),
                    greater.Then(BinaryExpressionType.Greater),
                    @in.Then(BinaryExpressionType.In),
                    notIn.Then(BinaryExpressionType.NotIn)
                )
                .And(shift)))
            .Then(static x =>
            {
                var result = x.Item1;
                foreach (var op in x.Item2)
                {
                    result = new BinaryExpression(op.Item1, result, op.Item2);
                }

                return result;
            });

        var equality = relational.And(ZeroOrMany(OneOf(
                    equal.Then(BinaryExpressionType.Equal),
                    notEqual.Then(BinaryExpressionType.NotEqual))
                .And(relational)))
            .Then(static x =>
            {
                var result = x.Item1;
                foreach (var op in x.Item2)
                {
                    result = new BinaryExpression(op.Item1, result, op.Item2);
                }

                return result;
            });

        // This is where Quest's parser differs from the NCalc default, as we want to handle
        // "not" here, rather than earlier. This is because we need to handle expressions like
        // "not my_object = null" as "not (my_object = null)" instead of "(not my_object) = null".
        var notOperator = equality.Unary(
            (not, value => new UnaryExpression(UnaryExpressionType.Not, value))
        );

        // FLEE's precedence, tightest first: and > or > xor, so "a or b and c" is "a or (b and c)".
        // and => not ( ( "and" | "&" ) not )* ;
        var andExpression = notOperator.LeftAssociative(
            (and, static (a, b) => new BinaryExpression(BinaryExpressionType.And, a, b)),
            (bitwiseAnd, static (a, b) => new BinaryExpression(BinaryExpressionType.BitwiseAnd, a, b))
        );

        // or => and ( ( "or" | "|" ) and )* ;
        var orExpression = andExpression.LeftAssociative(
            (or, static (a, b) => new BinaryExpression(BinaryExpressionType.Or, a, b)),
            (bitwiseOr, static (a, b) => new BinaryExpression(BinaryExpressionType.BitwiseOr, a, b))
        );

        // "xor" text keyword → BitwiseXOr node. NcalcExpressionEvaluator intercepts it (along with
        // And/Or) so that, as in FLEE, it's logical for booleans and bitwise for integers - NCalc's
        // own BitwiseXOr would return UInt64 for booleans.
        // Note: "^" is exponentiation (FLEE compat), not XOR.
        // logical => or ( "xor" or )* ;
        var logical = orExpression.LeftAssociative(
            (xor, static (a, b) => new BinaryExpression(BinaryExpressionType.BitwiseXOr, a, b))
        );

        // ternary => logical("?" logical ":" logical) ?
        var ternary = logical.And(ZeroOrOneOrDefault(questionMark.SkipAnd(logical).AndSkip(colon).And(logical)))
            .Then(x => x.Item2.Item1 == null
                ? x.Item1
                : new TernaryExpression(x.Item1, x.Item2.Item1, x.Item2.Item2))
            .Or(logical);

        var operatorSequence = ternary.LeftAssociative(
            (OneOrMany(OneOf(
                    divided, times, modulo, plus,
                    minus, leftShift, rightShift, greaterOrEqual,
                    lesserOrEqual, greater, lesser, equal,
                    notEqual)),
                static (_, _) => throw new InvalidOperationException("Unknown operator sequence.")));

        expression.Parser = operatorSequence;
        var expressionParser = expression.AndSkip(ZeroOrMany(Literals.WhiteSpace(true))).Eof()
            .ElseError(InvalidTokenMessage);

        Parser = expressionParser;
    }

    // Parlot 1's ZeroOrOne: the match, or default(T) when there is none. Parlot 2's ZeroOrOne
    // returns a list instead.
    private static Parser<T> ZeroOrOneOrDefault<T>(Parser<T> parser) =>
        Optional(parser).Then(x => x.OrDefault()!);

    public static LogicalExpression Parse(string text, CancellationToken cancellationToken = default)
    {
        var context = new ParseContext(new Scanner(text), cancellationToken: cancellationToken);
        if (Parser.TryParse(context, out var result, out var error))
        {
            return result;
        }

        var message = error != null
            ? $"{error.Message} at position {error.Position}"
            : $"Error parsing the expression at position {context.Scanner.Cursor.Position}";

        throw new NCalcParserException(message);
    }
}