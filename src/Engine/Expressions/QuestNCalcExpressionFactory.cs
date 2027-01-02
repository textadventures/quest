// Based on https://github.com/ncalc/ncalc/blob/master/src/NCalc.Core/Factories/LogicalExpressionFactory.cs

using System.Globalization;
using NCalc;
using NCalc.Exceptions;
using NCalc.Factories;

namespace QuestViva.Engine.Expressions;

public class QuestNCalcExpressionFactory : ILogicalExpressionFactory
{
    private static QuestNCalcExpressionFactory? _instance;

    // Quest's grammar has no options and always reads numbers invariantly, so the options and
    // culture NCalc passes through are ignored.
    public LogicalExpression Create(string expression, LogicalExpressionParserOptions? options = null,
        CultureInfo? cultureInfo = null, CancellationToken cancellationToken = default)
    {
        try
        {
            return QuestNCalcLogicalExpressionParser.Parse(expression, cancellationToken);
        }
        // A parser error is thrown as it is. Wrapped in another, its message would be too deep for
        // an expression inside an expression, such as Eval or "{=...}", to report.
        catch (Exception exception) when (exception is not NCalcParserException)
        {
            throw new NCalcParserException("Error parsing the expression.", exception);
        }
    }

    public static QuestNCalcExpressionFactory GetInstance()
    {
        return _instance ??= new QuestNCalcExpressionFactory();
    }
}
